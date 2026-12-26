-- =============================================================================
-- app-finanzas :: Corregir compras en cuotas mal cargadas
-- =============================================================================
-- 1. Una cuota cuenta como pagada tambien cuando el usuario marco como pagado el
--    resumen de esa tarjeta y mes (antes "Pagado" quedaba en 0 hasta que
--    terminaba el mes).
-- 2. "Recalcular saldo" reparte el saldo nuevo solo entre las cuotas que faltan
--    pagar. Antes incluia las ya pagadas de meses sin cerrar, y el saldo
--    pendiente no coincidia con el que se habia escrito.
-- 3. `editar_compra_cuotas`: corrige una compra ya registrada y rehace sus
--    cuotas en los meses abiertos.
-- El borrado de una compra usa la policy existente y el ON DELETE CASCADE de sus
-- cuotas; el trigger de meses cerrados sigue frenando lo que corresponde.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Cuotas pagadas (mismas columnas que antes: las otras vistas la usan)
-- -----------------------------------------------------------------------------
create or replace view public.v_cuotas_detalle
with (security_invoker = true) as
select
  cc.id                                       as compra_cuota_id,
  cc.tarjeta_id,
  k.numero                                    as numero_cuota,
  (cc.primer_periodo_impacto + make_interval(months => k.numero - 1))::date as periodo,
  coalesce(m.monto,
           public.monto_cuota(cc.monto_total, cc.cantidad_cuotas, k.numero,
                              cc.saldo_recalculado, cc.recalculo_desde_cuota)) as monto,
  (
    (cc.primer_periodo_impacto + make_interval(months => k.numero - 1))::date < public.mes_actual()
    or coalesce(pm.estado = 'cerrado', false)
    or rp.id is not null
  )                                           as pagada
from public.compras_cuotas cc
cross join lateral generate_series(1, cc.cantidad_cuotas) as k(numero)
left join public.movimientos m
  on m.compra_cuota_id = cc.id and m.numero_cuota = k.numero
left join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
left join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
left join public.periodos_mes pm on pm.id = fm.periodo_id
left join public.resumenes_pagados rp
  on rp.tarjeta_id = cc.tarjeta_id
 and rp.periodo_pago = (cc.primer_periodo_impacto + make_interval(months => k.numero - 1))::date;

comment on view public.v_cuotas_detalle is
  'Cada cuota de cada compra con su monto vigente y si ya esta pagada (mes vencido, mes cerrado o resumen marcado como pagado).';

comment on view public.v_estado_compra_cuotas is
  'Resumen por compra: pagado (cuotas vencidas, de meses cerrados o de resumenes pagados), saldo pendiente y desvio.';

-- -----------------------------------------------------------------------------
-- 2. Recalcular saldo desde la primera cuota que falta pagar
-- -----------------------------------------------------------------------------
create or replace function public.recalcular_cuotas_pendientes(
  p_compra_cuota_id uuid,
  p_nuevo_saldo numeric
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_compra public.compras_cuotas%rowtype;
  v_desde integer;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  select cc.* into v_compra
  from public.compras_cuotas cc
  join public.tarjetas_credito tc on tc.id = cc.tarjeta_id
  where cc.id = p_compra_cuota_id and tc.usuario_id = v_usuario_id;

  if not found then
    raise exception 'Compra no encontrada o sin permiso';
  end if;

  if p_nuevo_saldo is null or p_nuevo_saldo <= 0 then
    raise exception 'Nuevo saldo debe ser positivo';
  end if;

  -- La primera cuota pendiente es la siguiente a la ultima pagada.
  select coalesce(max(d.numero_cuota) filter (where d.pagada), 0) + 1 into v_desde
  from public.v_cuotas_detalle d
  where d.compra_cuota_id = p_compra_cuota_id;

  if v_desde > v_compra.cantidad_cuotas then
    raise exception 'No hay cuotas pendientes para recalcular';
  end if;

  update public.compras_cuotas
  set saldo_recalculado = round(p_nuevo_saldo, 2),
      recalculo_desde_cuota = v_desde
  where id = p_compra_cuota_id;

  update public.movimientos m
  set monto = public.monto_cuota(v_compra.monto_total, v_compra.cantidad_cuotas, m.numero_cuota,
                                 round(p_nuevo_saldo, 2), v_desde),
      ajustado_manualmente = true
  where m.compra_cuota_id = p_compra_cuota_id
    and m.numero_cuota >= v_desde;
end
$$;

revoke execute on function public.recalcular_cuotas_pendientes(uuid, numeric) from public, anon;
grant execute on function public.recalcular_cuotas_pendientes(uuid, numeric) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Editar una compra
--    * Si cambian el monto, la cantidad de cuotas o el primer vencimiento, el
--      plan se rehace: se descartan los ajustes a mano y el recalculo de saldo.
--      No se permite si alguna cuota esta en un mes cerrado.
--    * Si no, solo se actualizan los datos (y la categoria y descripcion de las
--      cuotas de meses abiertos).
-- -----------------------------------------------------------------------------
create or replace function public.editar_compra_cuotas(
  p_compra_cuota_id uuid,
  p_tarjeta_id uuid,
  p_descripcion text,
  p_monto_total numeric,
  p_cantidad_cuotas integer,
  p_fecha_compra date,
  p_primer_periodo_impacto date,
  p_categoria_plantilla_id uuid,
  p_es_monto_variable boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_compra public.compras_cuotas%rowtype;
  v_primer date := date_trunc('month', p_primer_periodo_impacto)::date;
  v_monto numeric := round(p_monto_total, 2);
  v_cambia_plan boolean;
  v_hay_cerradas boolean;
  v_periodos_abiertos uuid[];
  v_mes_sin_categoria date;
  v_periodo date;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  select cc.* into v_compra
  from public.compras_cuotas cc
  join public.tarjetas_credito tc on tc.id = cc.tarjeta_id
  where cc.id = p_compra_cuota_id and tc.usuario_id = v_usuario_id
  for update of cc;

  if not found then
    raise exception 'Compra no encontrada o sin permiso';
  end if;

  if not exists (
    select 1 from public.tarjetas_credito
    where id = p_tarjeta_id and usuario_id = v_usuario_id
  ) then
    raise exception 'Tarjeta no encontrada o sin permiso';
  end if;

  if not exists (
    select 1
    from public.categorias_plantilla cp
    join public.fondos_plantilla fp on fp.id = cp.fondo_plantilla_id
    where cp.id = p_categoria_plantilla_id and fp.usuario_id = v_usuario_id
  ) then
    raise exception 'Categoria no encontrada o sin permiso';
  end if;

  if v_monto is null or v_monto <= 0 then
    raise exception 'El monto total debe ser mayor a 0';
  end if;

  if p_cantidad_cuotas is null or p_cantidad_cuotas < 1 then
    raise exception 'La cantidad de cuotas debe ser al menos 1';
  end if;

  if p_fecha_compra is null or v_primer is null then
    raise exception 'Faltan la fecha de compra o el primer vencimiento';
  end if;

  if v_primer < date_trunc('month', p_fecha_compra)::date then
    raise exception 'El primer vencimiento no puede ser anterior al mes de la compra';
  end if;

  v_cambia_plan := v_monto <> v_compra.monto_total
    or p_cantidad_cuotas <> v_compra.cantidad_cuotas
    or v_primer <> v_compra.primer_periodo_impacto;

  -- Meses donde esta compra ya tiene cuotas cargadas.
  select
    coalesce(bool_or(pm.estado = 'cerrado'), false),
    coalesce(array_agg(pm.id) filter (where pm.estado <> 'cerrado'), '{}')
  into v_hay_cerradas, v_periodos_abiertos
  from public.movimientos m
  join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
  join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join public.periodos_mes pm on pm.id = fm.periodo_id
  where m.compra_cuota_id = p_compra_cuota_id;

  if v_hay_cerradas and (v_cambia_plan or p_tarjeta_id <> v_compra.tarjeta_id) then
    raise exception 'Esta compra tiene cuotas en un mes cerrado: reabrí ese mes para cambiar el monto, las cuotas, el vencimiento o la tarjeta';
  end if;

  -- La categoria nueva tiene que existir en los meses donde ya hay cuotas; si
  -- no, la cuota desapareceria del presupuesto sin aviso.
  if p_categoria_plantilla_id is distinct from v_compra.categoria_plantilla_id then
    select min(pm.periodo) into v_mes_sin_categoria
    from public.periodos_mes pm
    where pm.id = any (v_periodos_abiertos)
      and not exists (
        select 1
        from public.fondos_mensuales fm
        join public.categorias_mensuales cm on cm.fondo_mensual_id = fm.id
        where fm.periodo_id = pm.id and cm.plantilla_id = p_categoria_plantilla_id
      );
    if v_mes_sin_categoria is not null then
      raise exception 'La categoría elegida no está en el mes %: sumá los fondos nuevos a ese mes y probá de nuevo',
        to_char(v_mes_sin_categoria, 'MM/YYYY');
    end if;
  end if;

  update public.compras_cuotas
  set tarjeta_id = p_tarjeta_id,
      descripcion = trim(p_descripcion),
      monto_total = v_monto,
      cantidad_cuotas = p_cantidad_cuotas,
      fecha_compra = p_fecha_compra,
      primer_periodo_impacto = v_primer,
      categoria_plantilla_id = p_categoria_plantilla_id,
      es_monto_variable = coalesce(p_es_monto_variable, false),
      saldo_recalculado = case when v_cambia_plan then null else saldo_recalculado end,
      recalculo_desde_cuota = case when v_cambia_plan then null else recalculo_desde_cuota end
  where id = p_compra_cuota_id;

  if v_cambia_plan then
    -- Sin cuotas cargadas no hay nada que rehacer: se cargan al abrir cada mes.
    if cardinality(v_periodos_abiertos) > 0 then
      delete from public.movimientos where compra_cuota_id = p_compra_cuota_id;

      for v_periodo in
        select pm.periodo
        from public.periodos_mes pm
        where pm.usuario_id = v_usuario_id
          and pm.estado <> 'cerrado'
          and pm.periodo between v_primer
            and (v_primer + make_interval(months => p_cantidad_cuotas - 1))::date
        order by pm.periodo
      loop
        perform public.liquidar_cuotas_tarjetas_periodo(v_periodo);
      end loop;
    end if;
  else
    update public.movimientos m
    set descripcion = trim(p_descripcion) || ' (' || m.numero_cuota || '/' || m.total_cuotas || ')',
        categoria_mensual_id = case
          when p_categoria_plantilla_id is distinct from v_compra.categoria_plantilla_id then (
            select nueva.id
            from public.categorias_mensuales nueva
            join public.fondos_mensuales nf on nf.id = nueva.fondo_mensual_id
            where nf.periodo_id = fm.periodo_id
              and nueva.plantilla_id = p_categoria_plantilla_id
            order by nueva.created_at
            limit 1
          )
          else m.categoria_mensual_id
        end
    from public.categorias_mensuales cm
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    where cm.id = m.categoria_mensual_id
      and m.compra_cuota_id = p_compra_cuota_id
      and fm.periodo_id = any (v_periodos_abiertos);
  end if;
end
$$;

comment on function public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean) is
  'Corrige una compra en cuotas y rehace sus cuotas en los meses abiertos.';

revoke execute on function public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean)
  from public, anon;
grant execute on function public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean)
  to authenticated;
