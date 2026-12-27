-- Compras en cuotas en dolares. Igual que en los gastos (F1), `monto_total` y las
-- cuotas siguen SIEMPRE en pesos; se guarda ademas el monto en dolares y la
-- cotizacion usada, que queda fija para todas las cuotas.

alter table public.compras_cuotas
  add column if not exists moneda text not null default 'ARS',
  add column if not exists monto_original numeric(14, 2),
  add column if not exists cotizacion numeric(14, 4),
  add column if not exists tipo_cotizacion text;

comment on column public.compras_cuotas.moneda is 'Moneda de la compra: ARS o USD. monto_total siempre esta en pesos.';
comment on column public.compras_cuotas.monto_original is 'Monto total en dolares (solo USD).';
comment on column public.compras_cuotas.cotizacion is 'Pesos por dolar usados para convertir (solo USD).';

alter table public.compras_cuotas drop constraint if exists compras_cuotas_moneda_chk;
alter table public.compras_cuotas
  add constraint compras_cuotas_moneda_chk check (
    (moneda = 'ARS' and monto_original is null and cotizacion is null and tipo_cotizacion is null)
    or
    (moneda = 'USD'
     and monto_original is not null and monto_original > 0
     and cotizacion is not null and cotizacion > 0
     and tipo_cotizacion is not null
     and tipo_cotizacion in ('oficial', 'mep', 'tarjeta', 'blue', 'manual')
     and abs(monto_total - round(monto_original * cotizacion, 2)) <= 0.01)
  );

-- Las dos funciones suman los datos de la moneda al final y con default, asi las
-- versiones viejas de la app siguen andando. Se borran las firmas anteriores para
-- no dejar dos versiones ambiguas.
drop function if exists public.registrar_compra_cuotas(uuid, text, numeric, integer, date, uuid, boolean, date);
drop function if exists public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean);

create or replace function public.registrar_compra_cuotas(
  p_tarjeta_id uuid,
  p_descripcion text,
  p_monto_total numeric,
  p_cantidad_cuotas integer,
  p_fecha_compra date,
  p_categoria_plantilla_id uuid default null,
  p_es_monto_variable boolean default false,
  p_primer_periodo_impacto date default null,
  p_moneda text default 'ARS',
  p_monto_original numeric default null,
  p_cotizacion numeric default null,
  p_tipo_cotizacion text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_compra_id uuid;
  v_tarjeta public.tarjetas_credito%rowtype;
  v_cat_plantilla public.categorias_plantilla%rowtype;
  v_primer_periodo_impacto date;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  select * into v_tarjeta
  from public.tarjetas_credito
  where id = p_tarjeta_id and usuario_id = v_usuario_id;

  if v_tarjeta is null then
    raise exception 'Tarjeta no encontrada o sin permiso';
  end if;

  if p_monto_total is null or p_monto_total <= 0 then
    raise exception 'El monto total debe ser mayor a 0';
  end if;

  if p_cantidad_cuotas is null or p_cantidad_cuotas < 1 then
    raise exception 'La cantidad de cuotas debe ser al menos 1';
  end if;

  if p_categoria_plantilla_id is null then
    raise exception 'Seleccioná la categoría del presupuesto donde se imputarán las cuotas';
  end if;

  select cp.* into v_cat_plantilla
  from public.categorias_plantilla cp
  join public.fondos_plantilla fp on fp.id = cp.fondo_plantilla_id
  where cp.id = p_categoria_plantilla_id and fp.usuario_id = v_usuario_id;

  if v_cat_plantilla is null then
    raise exception 'Categoria no encontrada o sin permiso';
  end if;

  if p_primer_periodo_impacto is not null then
    v_primer_periodo_impacto := date_trunc('month', p_primer_periodo_impacto)::date;
  else
    v_primer_periodo_impacto := public.calcular_primer_periodo_impacto(
      p_fecha_compra, v_tarjeta.dia_cierre, v_tarjeta.mes_impacto_offset
    );
  end if;

  if v_primer_periodo_impacto < date_trunc('month', p_fecha_compra)::date then
    raise exception 'El primer vencimiento no puede ser anterior al mes de la compra';
  end if;

  insert into public.compras_cuotas (
    tarjeta_id,
    descripcion,
    monto_total,
    cantidad_cuotas,
    fecha_compra,
    primer_periodo_impacto,
    categoria_plantilla_id,
    es_monto_variable,
    moneda,
    monto_original,
    cotizacion,
    tipo_cotizacion
  )
  values (
    p_tarjeta_id,
    p_descripcion,
    p_monto_total,
    p_cantidad_cuotas,
    p_fecha_compra,
    v_primer_periodo_impacto,
    p_categoria_plantilla_id,
    coalesce(p_es_monto_variable, false),
    coalesce(p_moneda, 'ARS'),
    p_monto_original,
    p_cotizacion,
    p_tipo_cotizacion
  )
  returning id into v_compra_id;

  return v_compra_id;
end
$$;

comment on function public.registrar_compra_cuotas(uuid, text, numeric, integer, date, uuid, boolean, date, text, numeric, numeric, text) is
  'Registra la compra en cuotas sin tocar movimientos: cada cuota se liquida al inicializar/sincronizar su periodo.';

revoke execute on function public.registrar_compra_cuotas(uuid, text, numeric, integer, date, uuid, boolean, date, text, numeric, numeric, text)
  from public, anon;
grant execute on function public.registrar_compra_cuotas(uuid, text, numeric, integer, date, uuid, boolean, date, text, numeric, numeric, text)
  to authenticated;

create or replace function public.editar_compra_cuotas(
  p_compra_cuota_id uuid,
  p_tarjeta_id uuid,
  p_descripcion text,
  p_monto_total numeric,
  p_cantidad_cuotas integer,
  p_fecha_compra date,
  p_primer_periodo_impacto date,
  p_categoria_plantilla_id uuid,
  p_es_monto_variable boolean default false,
  p_moneda text default 'ARS',
  p_monto_original numeric default null,
  p_cotizacion numeric default null,
  p_tipo_cotizacion text default null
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
      moneda = coalesce(p_moneda, 'ARS'),
      monto_original = p_monto_original,
      cotizacion = p_cotizacion,
      tipo_cotizacion = p_tipo_cotizacion,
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

comment on function public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean, text, numeric, numeric, text) is
  'Corrige una compra en cuotas y rehace sus cuotas en los meses abiertos.';

revoke execute on function public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean, text, numeric, numeric, text)
  from public, anon;
grant execute on function public.editar_compra_cuotas(uuid, uuid, text, numeric, integer, date, date, uuid, boolean, text, numeric, numeric, text)
  to authenticated;
