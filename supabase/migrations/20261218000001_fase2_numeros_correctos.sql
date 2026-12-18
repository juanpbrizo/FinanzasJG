-- =============================================================================
-- app-finanzas :: Fase 2 de correcciones — numeros correctos
-- =============================================================================
-- 1. Monto de cada cuota en un solo lugar (`monto_cuota`): la ultima cuota
--    absorbe el redondeo ($100 en 3 = 33,33 + 33,33 + 33,34).
-- 2. "Recalcular saldo" se guarda en la compra, asi las cuotas que todavia no
--    se liquidaron tambien salen con el monto nuevo.
-- 3. Limite disponible: una cuota cuenta como pagada cuando su mes de
--    vencimiento ya paso (o su mes esta cerrado), no solo al cerrar el mes.
-- 4. inicializar_periodo:
--      * copia el monto sugerido de las categorias y omite las inactivas
--        (igual que sincronizar_fondos_desde_plantilla),
--      * toma ingresos fijos y sobrante del ULTIMO mes existente, no solo del
--        mes inmediatamente anterior,
--      * el dia de un ingreso fijo se ajusta al ultimo dia del mes,
--      * el sobrante se guarda en `periodos_mes.saldo_arrastrado` y entra en
--        "dinero sin asignar"; si hay un fondo de ahorro/inversion se le asigna
--        a ese fondo. Antes, sin fondo de ahorro el sobrante se perdia, y con
--        fondo el "sin asignar" quedaba negativo por ese monto.
-- 5. transferir_entre_fondos valida contra lo disponible del fondo origen
--    (presupuestado - gastado), no contra lo presupuestado.
-- =============================================================================

-- Zona horaria de referencia para decidir "el mes en curso".
create or replace function public.mes_actual()
returns date language sql stable set search_path = '' as $$
  select date_trunc('month', (now() at time zone 'America/Argentina/Buenos_Aires'))::date;
$$;

grant execute on function public.mes_actual() to authenticated;

-- -----------------------------------------------------------------------------
-- 1 y 2. Monto de cada cuota
-- -----------------------------------------------------------------------------
alter table public.compras_cuotas
  add column if not exists saldo_recalculado numeric(14, 2)
    check (saldo_recalculado is null or saldo_recalculado > 0),
  add column if not exists recalculo_desde_cuota integer
    check (recalculo_desde_cuota is null or recalculo_desde_cuota >= 1);

comment on column public.compras_cuotas.saldo_recalculado is
  'Saldo indicado por el usuario al recalcular; se reparte entre las cuotas desde recalculo_desde_cuota.';
comment on column public.compras_cuotas.recalculo_desde_cuota is
  'Primera cuota a la que aplica saldo_recalculado.';

-- Monto teorico original de la cuota k (sin recalculos).
create or replace function public.monto_cuota_teorico(
  p_monto_total numeric,
  p_cantidad integer,
  p_numero integer
)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_numero = p_cantidad
      then p_monto_total - round(p_monto_total / p_cantidad, 2) * (p_cantidad - 1)
    else round(p_monto_total / p_cantidad, 2)
  end;
$$;

-- Monto vigente de la cuota k, teniendo en cuenta un recalculo de saldo.
create or replace function public.monto_cuota(
  p_monto_total numeric,
  p_cantidad integer,
  p_numero integer,
  p_saldo_recalculado numeric,
  p_desde integer
)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_saldo_recalculado is not null and p_desde is not null and p_numero >= p_desde
      then public.monto_cuota_teorico(p_saldo_recalculado, p_cantidad - p_desde + 1, p_numero - p_desde + 1)
    else public.monto_cuota_teorico(p_monto_total, p_cantidad, p_numero)
  end;
$$;

grant execute on function public.monto_cuota_teorico(numeric, integer, integer) to authenticated;
grant execute on function public.monto_cuota(numeric, integer, integer, numeric, integer) to authenticated;

create or replace function public.liquidar_cuotas_tarjetas_periodo(p_periodo date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
  v_periodo_estado public.estado_periodo;
  v_insertados integer := 0;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  p_periodo := date_trunc('month', p_periodo)::date;

  select id, estado into v_periodo_id, v_periodo_estado
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo = p_periodo;

  if v_periodo_id is null then
    return 0;
  end if;

  if v_periodo_estado = 'cerrado' then
    raise exception 'El periodo % esta cerrado y no admite liquidacion de cuotas',
      to_char(p_periodo, 'YYYY-MM');
  end if;

  insert into public.movimientos (
    usuario_id,
    categoria_mensual_id,
    descripcion,
    monto,
    fecha_transaccion,
    medio_pago,
    compra_cuota_id,
    numero_cuota,
    total_cuotas,
    monto_teorico,
    ajustado_manualmente
  )
  select distinct on (c.id)
    v_usuario_id,
    c.categoria_mensual_id,
    c.descripcion || ' (' || c.numero || '/' || c.cantidad_cuotas || ')',
    public.monto_cuota(c.monto_total, c.cantidad_cuotas, c.numero,
                       c.saldo_recalculado, c.recalculo_desde_cuota),
    p_periodo,
    'credito',
    c.id,
    c.numero,
    c.cantidad_cuotas,
    public.monto_cuota_teorico(c.monto_total, c.cantidad_cuotas, c.numero),
    false
  from (
    select
      cc.*,
      cm.id as categoria_mensual_id,
      cm.created_at as categoria_created_at,
      ((extract(year from p_periodo)::int - extract(year from cc.primer_periodo_impacto)::int) * 12
        + (extract(month from p_periodo)::int - extract(month from cc.primer_periodo_impacto)::int)
        + 1) as numero
    from public.compras_cuotas cc
    join public.tarjetas_credito tc
      on tc.id = cc.tarjeta_id
     and tc.usuario_id = v_usuario_id
    join public.categorias_mensuales cm
      on cm.plantilla_id = cc.categoria_plantilla_id
    join public.fondos_mensuales fm
      on fm.id = cm.fondo_mensual_id
     and fm.periodo_id = v_periodo_id
  ) c
  where c.numero between 1 and c.cantidad_cuotas
  order by c.id, c.categoria_created_at
  on conflict do nothing;

  get diagnostics v_insertados = row_count;
  return v_insertados;
end
$$;

revoke execute on function public.liquidar_cuotas_tarjetas_periodo(date) from public, anon;
grant execute on function public.liquidar_cuotas_tarjetas_periodo(date) to authenticated;

-- Recalcular saldo: se guarda en la compra y se aplica a las cuotas ya
-- liquidadas en meses abiertos y a las que se liquiden despues.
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

  -- La primera cuota pendiente es la siguiente a la ultima de un mes cerrado.
  select coalesce(max(m.numero_cuota), 0) + 1 into v_desde
  from public.movimientos m
  join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
  join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join public.periodos_mes pm on pm.id = fm.periodo_id
  where m.compra_cuota_id = p_compra_cuota_id
    and pm.estado = 'cerrado';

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

comment on function public.recalcular_cuotas_pendientes(uuid, numeric) is
  'Reparte un saldo nuevo entre las cuotas no pagadas (liquidadas o futuras) de una compra.';

revoke execute on function public.recalcular_cuotas_pendientes(uuid, numeric) from public, anon;
grant execute on function public.recalcular_cuotas_pendientes(uuid, numeric) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Estado de cada cuota y limite disponible
-- -----------------------------------------------------------------------------
-- Una fila por cuota (liquidada o no) con su monto vigente y si esta pagada.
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
  )                                           as pagada
from public.compras_cuotas cc
cross join lateral generate_series(1, cc.cantidad_cuotas) as k(numero)
left join public.movimientos m
  on m.compra_cuota_id = cc.id and m.numero_cuota = k.numero
left join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
left join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
left join public.periodos_mes pm on pm.id = fm.periodo_id;

comment on view public.v_cuotas_detalle is
  'Cada cuota de cada compra con su monto vigente y si ya esta pagada (mes vencido o cerrado).';

grant select on public.v_cuotas_detalle to authenticated;

drop view if exists public.v_estado_compra_cuotas;
create view public.v_estado_compra_cuotas
with (security_invoker = true) as
select
  cc.id                                                     as compra_cuota_id,
  cc.tarjeta_id,
  cc.descripcion,
  cc.monto_total                                            as monto_pactado_original,
  coalesce(sum(d.monto) filter (where d.pagada), 0)         as total_pagado_acumulado,
  coalesce(sum(d.monto) filter (where not d.pagada), 0)     as saldo_pendiente,
  coalesce(sum(d.monto), 0) - cc.monto_total                as desvio_acumulado,
  cc.cantidad_cuotas                                        as cuotas_totales,
  count(*) filter (where d.pagada)                          as cuotas_pagadas,
  count(*) filter (where not d.pagada)                      as cuotas_pendientes
from public.compras_cuotas cc
join public.v_cuotas_detalle d on d.compra_cuota_id = cc.id
group by cc.id;

comment on view public.v_estado_compra_cuotas is
  'Resumen por compra: pagado (cuotas vencidas o de meses cerrados), saldo pendiente y desvio.';

grant select on public.v_estado_compra_cuotas to authenticated;

drop view if exists public.v_resumen_tarjetas;
create view public.v_resumen_tarjetas
with (security_invoker = true) as
with comprometido_cuotas as (
  select tarjeta_id, sum(monto) as comprometido
  from public.v_cuotas_detalle
  where not pagada
  group by tarjeta_id
),
comprometido_suscripciones as (
  select tarjeta_id, sum(monto) as comprometido
  from public.suscripciones
  where activa = true
  group by tarjeta_id
)
select
  tc.id                                                         as tarjeta_id,
  tc.nombre,
  tc.limite_total,
  coalesce(cc.comprometido, 0) + coalesce(cs.comprometido, 0)  as comprometido,
  tc.limite_total - coalesce(cc.comprometido, 0) - coalesce(cs.comprometido, 0) as disponible
from public.tarjetas_credito tc
left join comprometido_cuotas cc on cc.tarjeta_id = tc.id
left join comprometido_suscripciones cs on cs.tarjeta_id = tc.id;

comment on view public.v_resumen_tarjetas is
  'Limite, comprometido (cuotas no vencidas + proximo cobro de suscripciones activas) y disponible.';

grant select on public.v_resumen_tarjetas to authenticated;

-- -----------------------------------------------------------------------------
-- 4a. Saldo arrastrado del mes anterior
-- -----------------------------------------------------------------------------
alter table public.periodos_mes
  add column if not exists saldo_arrastrado numeric(14, 2) not null default 0
    check (saldo_arrastrado >= 0);

comment on column public.periodos_mes.saldo_arrastrado is
  'Presupuesto no gastado del mes anterior que se suma al dinero disponible de este mes.';

drop view if exists public.v_resumen_periodo;
create view public.v_resumen_periodo
with (security_invoker = true) as
select
  pm.id         as periodo_id,
  pm.usuario_id,
  pm.periodo,
  coalesce(i.total_ingresos, 0)      as total_ingresos,
  coalesce(f.total_presupuestado, 0) as total_presupuestado,
  coalesce(g.total_gastado, 0)       as total_gastado,
  coalesce(i.total_ingresos, 0) + pm.saldo_arrastrado - coalesce(f.total_presupuestado, 0)
                                     as dinero_sin_asignar,
  pm.saldo_arrastrado
from public.periodos_mes pm
left join (
  select periodo_id, sum(monto) as total_ingresos
  from public.ingresos
  group by periodo_id
) i on i.periodo_id = pm.id
left join (
  select periodo_id, sum(monto_presupuestado) as total_presupuestado
  from public.fondos_mensuales
  group by periodo_id
) f on f.periodo_id = pm.id
left join (
  select fm.periodo_id, sum(mov.monto) as total_gastado
  from public.movimientos mov
  join public.categorias_mensuales cm on cm.id = mov.categoria_mensual_id
  join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  group by fm.periodo_id
) g on g.periodo_id = pm.id;

comment on view public.v_resumen_periodo is
  'Resumen del mes. dinero_sin_asignar = ingresos + saldo arrastrado - presupuestado.';

grant select on public.v_resumen_periodo to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Inicializacion del periodo
-- -----------------------------------------------------------------------------
create or replace function public.inicializar_periodo(
  p_periodo date,
  p_arrastrar_saldos boolean default true
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
  v_anterior public.periodos_mes%rowtype;
  v_fondo_plantilla record;
  v_fondo_mensual_id uuid;
  v_fondo_ahorro_id uuid;
  v_ultimo_dia integer;
  v_sobrante numeric := 0;
  v_gastado_anterior numeric := 0;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  if extract(day from p_periodo) <> 1 then
    raise exception 'Periodo debe ser dia 1 del mes';
  end if;

  v_ultimo_dia := extract(day from (p_periodo + interval '1 month' - interval '1 day'))::integer;

  select id into v_periodo_id
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo = p_periodo;

  if v_periodo_id is not null then
    perform public.liquidar_cuotas_tarjetas_periodo(p_periodo);
    perform public.liquidar_suscripciones_periodo(p_periodo);
    return v_periodo_id;
  end if;

  -- Ultimo mes existente antes de este (no necesariamente el inmediato).
  select * into v_anterior
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo < p_periodo
  order by periodo desc
  limit 1;

  if found and p_arrastrar_saldos then
    select coalesce(sum(m.monto), 0) into v_gastado_anterior
    from public.movimientos m
    join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    where fm.periodo_id = v_anterior.id;

    select coalesce(sum(monto_presupuestado), 0) - v_gastado_anterior into v_sobrante
    from public.fondos_mensuales
    where periodo_id = v_anterior.id;
  end if;

  insert into public.periodos_mes (usuario_id, periodo, estado, inicializado_at, saldo_arrastrado)
  values (v_usuario_id, p_periodo, 'borrador', now(), round(greatest(v_sobrante, 0), 2))
  returning id into v_periodo_id;

  for v_fondo_plantilla in
    select * from public.fondos_plantilla
    where usuario_id = v_usuario_id and activo = true
    order by prioridad asc, nombre asc
  loop
    insert into public.fondos_mensuales (periodo_id, plantilla_id, nombre, monto_presupuestado, tipo, prioridad)
    values (v_periodo_id, v_fondo_plantilla.id, v_fondo_plantilla.nombre,
            v_fondo_plantilla.monto_sugerido, v_fondo_plantilla.tipo, v_fondo_plantilla.prioridad)
    returning id into v_fondo_mensual_id;

    if v_fondo_ahorro_id is null and v_fondo_plantilla.tipo in ('ahorro', 'inversion') then
      v_fondo_ahorro_id := v_fondo_mensual_id;
    end if;

    insert into public.categorias_mensuales (fondo_mensual_id, plantilla_id, nombre, monto_presupuestado)
    select v_fondo_mensual_id, cp.id, cp.nombre, cp.monto_sugerido
    from public.categorias_plantilla cp
    where cp.fondo_plantilla_id = v_fondo_plantilla.id and cp.activo = true
    order by cp.nombre asc;
  end loop;

  if v_anterior.id is not null then
    insert into public.ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
    select
      v_periodo_id,
      i.descripcion,
      i.monto,
      true,
      p_periodo + (least(extract(day from i.fecha)::integer, v_ultimo_dia) - 1)
    from public.ingresos i
    where i.periodo_id = v_anterior.id and i.es_fijo = true;
  end if;

  -- Sobrante: queda en saldo_arrastrado (dinero sin asignar) y, si hay fondo
  -- de ahorro/inversion, se le asigna a ese fondo.
  if v_sobrante > 0 and v_fondo_ahorro_id is not null then
    update public.fondos_mensuales
    set monto_presupuestado = monto_presupuestado + round(v_sobrante, 2)
    where id = v_fondo_ahorro_id;
  end if;

  perform public.liquidar_cuotas_tarjetas_periodo(p_periodo);
  perform public.liquidar_suscripciones_periodo(p_periodo);

  return v_periodo_id;
end;
$$;

comment on function public.inicializar_periodo(date, boolean) is
  'Crea el mes desde la plantilla, trae ingresos fijos y saldo arrastrado del ultimo mes, y liquida cuotas y suscripciones.';

revoke execute on function public.inicializar_periodo(date, boolean) from public, anon;
grant execute on function public.inicializar_periodo(date, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Transferencias contra lo disponible
-- -----------------------------------------------------------------------------
create or replace function public.transferir_entre_fondos(
  p_periodo_id uuid,
  p_origen_id uuid,
  p_destino_id uuid,
  p_monto numeric,
  p_motivo text default 'Reasignación de fondos'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo public.periodos_mes%rowtype;
  v_origen public.fondos_mensuales%rowtype;
  v_destino_ok boolean;
  v_gastado_origen numeric;
  v_disponible numeric;
  v_transferencia_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  if p_origen_id = p_destino_id then
    raise exception 'Origen y destino no pueden ser el mismo fondo';
  end if;

  if p_monto is null or p_monto <= 0 then
    raise exception 'Monto debe ser positivo';
  end if;

  select * into v_periodo
  from public.periodos_mes
  where id = p_periodo_id and usuario_id = v_usuario_id;

  if not found then
    raise exception 'Periodo no encontrado o sin permiso';
  end if;

  if v_periodo.estado = 'cerrado' then
    raise exception 'No se puede transferir en un periodo cerrado';
  end if;

  select * into v_origen
  from public.fondos_mensuales
  where id = p_origen_id and periodo_id = p_periodo_id
  for update;

  select exists (
    select 1 from public.fondos_mensuales
    where id = p_destino_id and periodo_id = p_periodo_id
  ) into v_destino_ok;

  if v_origen.id is null or not v_destino_ok then
    raise exception 'Fondos origen o destino no encontrados';
  end if;

  select coalesce(sum(m.monto), 0) into v_gastado_origen
  from public.movimientos m
  join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
  where cm.fondo_mensual_id = p_origen_id;

  v_disponible := v_origen.monto_presupuestado - v_gastado_origen;

  if p_monto > v_disponible then
    raise exception 'Saldo insuficiente en "%": quedan % disponibles (presupuesto % menos % gastado)',
      v_origen.nombre,
      to_char(greatest(v_disponible, 0), 'FM999999990.00'),
      to_char(v_origen.monto_presupuestado, 'FM999999990.00'),
      to_char(v_gastado_origen, 'FM999999990.00');
  end if;

  insert into public.transferencias_fondos (periodo_id, fondo_origen_id, fondo_destino_id, monto, motivo)
  values (p_periodo_id, p_origen_id, p_destino_id, p_monto, p_motivo)
  returning id into v_transferencia_id;

  update public.fondos_mensuales
  set monto_presupuestado = monto_presupuestado - p_monto
  where id = p_origen_id;

  update public.fondos_mensuales
  set monto_presupuestado = monto_presupuestado + p_monto
  where id = p_destino_id;

  return v_transferencia_id;
end
$$;

revoke execute on function public.transferir_entre_fondos(uuid, uuid, uuid, numeric, text) from public, anon;
grant execute on function public.transferir_entre_fondos(uuid, uuid, uuid, numeric, text) to authenticated;
