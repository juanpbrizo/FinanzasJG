-- =============================================================================
-- app-finanzas :: Servicios fijos (alquiler, luz, expensas)
-- =============================================================================
-- Un servicio se paga por transferencia, debito o efectivo y se descuenta solo al
-- armar el mes. Los que se cobran en la tarjeta siguen siendo suscripciones.
--
-- * El monto tiene historial: cada cambio dice desde que mes vale, y los meses
--   anteriores no se tocan.
-- * El cobro es un gasto comun. Si el servicio no tiene categoria va al fondo
--   automatico "Servicios fijos" del mes, cuyo presupuesto es siempre lo gastado:
--   asi baja lo sin asignar y nunca queda pasado.
-- * Se engancha en liquidar_suscripciones_periodo, que ya llaman
--   inicializar_periodo y sincronizar_fondos_desde_plantilla: no hace falta
--   redefinir esas dos.

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
create table public.servicios_fijos (
  id                     uuid primary key default gen_random_uuid(),
  usuario_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre                 text not null check (length(trim(nombre)) > 0),
  dia_cobro              integer not null default 1 check (dia_cobro between 1 and 31),
  medio_pago             public.medio_pago not null default 'transferencia'
                           check (medio_pago <> 'credito'),
  cuenta_id              uuid references public.cuentas (id) on delete set null,
  categoria_plantilla_id uuid references public.categorias_plantilla (id) on delete set null,
  activo                 boolean not null default true,
  archivado_at           timestamptz,
  created_at             timestamptz not null default now()
);

create unique index servicios_fijos_usuario_nombre_uq
  on public.servicios_fijos (usuario_id, lower(trim(nombre))) where archivado_at is null;
create index servicios_fijos_cuenta_idx on public.servicios_fijos (cuenta_id);
create index servicios_fijos_categoria_idx on public.servicios_fijos (categoria_plantilla_id);

comment on table public.servicios_fijos is
  'Gastos que se repiten todos los meses y no se pagan con tarjeta. Se descuentan al armar el mes.';
comment on column public.servicios_fijos.categoria_plantilla_id is
  'Donde se imputa. NULL = al fondo automatico "Servicios fijos" del mes.';
comment on column public.servicios_fijos.archivado_at is
  'Se elimino despues de haberse cobrado: se conserva por los meses anteriores.';

create table public.servicios_montos (
  servicio_id uuid not null references public.servicios_fijos (id) on delete cascade,
  desde       date not null check (extract(day from desde) = 1),
  monto       numeric(14, 2) not null check (monto > 0),
  moneda      text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  created_at  timestamptz not null default now(),
  primary key (servicio_id, desde)
);

comment on table public.servicios_montos is
  'Historial del monto de cada servicio: vale desde ese mes hasta el proximo cambio.';

alter table public.movimientos
  add column servicio_id uuid references public.servicios_fijos (id) on delete set null,
  add column periodo_servicio date,
  add constraint movimientos_servicio_periodo_chk
    check (servicio_id is null or periodo_servicio is not null);

create unique index movimientos_servicio_periodo_uq
  on public.movimientos (servicio_id, periodo_servicio) where servicio_id is not null;

comment on column public.movimientos.servicio_id is 'Servicio fijo que origino este cobro.';
comment on column public.movimientos.periodo_servicio is
  'Mes (dia 1) del cobro del servicio. Clave de idempotencia.';

alter table public.fondos_mensuales
  add column de_servicios boolean not null default false;
comment on column public.fondos_mensuales.de_servicios is
  'Fondo automatico de los servicios sin categoria: su presupuesto sigue a lo gastado.';
create unique index fondos_mensuales_de_servicios_uq
  on public.fondos_mensuales (periodo_id) where de_servicios;

alter table public.servicios_fijos enable row level security;
alter table public.servicios_montos enable row level security;

create policy "servicios_fijos propios" on public.servicios_fijos
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (
    usuario_id = (select auth.uid())
    and (cuenta_id is null or public.es_cuenta_propia(cuenta_id))
    and (categoria_plantilla_id is null
         or public.es_categoria_plantilla_propia(categoria_plantilla_id))
  );

create policy "servicios_montos propios" on public.servicios_montos
  for select to authenticated
  using (exists (
    select 1 from public.servicios_fijos s
    where s.id = servicio_id and s.usuario_id = (select auth.uid())
  ));

-- Las altas, bajas y montos pasan por las funciones de abajo.
revoke all on public.servicios_fijos, public.servicios_montos from anon, authenticated;
grant select on public.servicios_fijos, public.servicios_montos to authenticated;
grant update (nombre, dia_cobro, medio_pago, cuenta_id, categoria_plantilla_id, activo)
  on public.servicios_fijos to authenticated;

-- -----------------------------------------------------------------------------
-- 2. El fondo automatico siempre tiene de presupuesto lo que se gasto
-- -----------------------------------------------------------------------------
create function public.fn_seguir_gasto_servicios()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_cambio record;
begin
  for v_cambio in
    select * from (values
      (1, case when tg_op <> 'INSERT' then old.categoria_mensual_id end,
          case when tg_op <> 'INSERT' then -old.monto end),
      (2, case when tg_op <> 'DELETE' then new.categoria_mensual_id end,
          case when tg_op <> 'DELETE' then new.monto end)
    ) x (orden, categoria_id, monto)
    where x.categoria_id is not null
    order by x.orden
  loop
    update public.categorias_mensuales cm
    set monto_presupuestado = greatest(0, cm.monto_presupuestado + v_cambio.monto)
    from public.fondos_mensuales fm
    where cm.id = v_cambio.categoria_id and fm.id = cm.fondo_mensual_id and fm.de_servicios;

    update public.fondos_mensuales fm
    set monto_presupuestado = greatest(0, fm.monto_presupuestado + v_cambio.monto)
    from public.categorias_mensuales cm
    where cm.id = v_cambio.categoria_id and fm.id = cm.fondo_mensual_id and fm.de_servicios;
  end loop;
  return null;
end
$$;

create trigger tr_seguir_gasto_servicios
after insert or delete or update of monto, categoria_mensual_id on public.movimientos
for each row execute function public.fn_seguir_gasto_servicios();

-- -----------------------------------------------------------------------------
-- 3. Cobrar
-- -----------------------------------------------------------------------------
-- Monto que vale en un mes, ya en pesos. Sin filas si todavia no empezo;
-- pesos = NULL si es en dolares y no hay cotizacion.
create function public.fn_cobro_servicio(p_servicio_id uuid, p_periodo date)
returns table (monto numeric, moneda text, pesos numeric, cotizacion numeric, tipo_cotizacion text)
language sql stable security invoker set search_path = '' as $$
  select
    v.monto, v.moneda,
    case when v.moneda = 'USD' then round(v.monto * c.valor, 2) else v.monto end,
    case when v.moneda = 'USD' then c.valor end,
    case when v.moneda = 'USD' then c.tipo end
  from (
    select sm.monto, sm.moneda, s.usuario_id
    from public.servicios_montos sm
    join public.servicios_fijos s on s.id = sm.servicio_id
    where sm.servicio_id = p_servicio_id and sm.desde <= p_periodo
    order by sm.desde desc
    limit 1
  ) v
  left join lateral (
    select cu.valor, cu.tipo
    from public.cotizaciones_usuario cu
    where cu.usuario_id = v.usuario_id and cu.tipo in ('oficial', 'mep')
    order by (cu.tipo = 'oficial') desc
    limit 1
  ) c on true;
$$;

-- Categoria del servicio en el fondo automatico del mes; los crea si faltan.
create function public.fn_categoria_de_servicios(p_periodo_id uuid, p_nombre text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_fondo_id uuid;
  v_categoria_id uuid;
  v_nombre text := 'Servicios fijos';
begin
  select id into v_fondo_id from public.fondos_mensuales
  where periodo_id = p_periodo_id and de_servicios;

  if v_fondo_id is null then
    -- Por si la persona ya tenia un fondo con ese nombre.
    while exists (
      select 1 from public.fondos_mensuales where periodo_id = p_periodo_id and nombre = v_nombre
    ) loop
      v_nombre := v_nombre || ' (automático)';
    end loop;
    insert into public.fondos_mensuales (periodo_id, nombre, tipo, prioridad, de_servicios)
    values (p_periodo_id, v_nombre, 'gasto', 0, true)
    returning id into v_fondo_id;
  end if;

  insert into public.categorias_mensuales (fondo_mensual_id, nombre)
  values (v_fondo_id, trim(p_nombre))
  on conflict (fondo_mensual_id, nombre) do nothing;

  select id into v_categoria_id from public.categorias_mensuales
  where fondo_mensual_id = v_fondo_id and nombre = trim(p_nombre);
  return v_categoria_id;
end
$$;

-- Cobra los servicios de un mes (o uno solo). No repite los ya cobrados.
create function public.liquidar_servicios_periodo(p_periodo date, p_servicio_id uuid default null)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
  v_servicio record;
  v_cobro record;
  v_categoria_id uuid;
  v_ultimo_dia integer;
  v_cobrados integer := 0;
begin
  -- El bloqueo evita cobrar dos veces si se arma el mes desde dos lados.
  select * into v_periodo from public.periodos_mes
  where usuario_id = (select auth.uid()) and periodo = p_periodo
  for update;
  if not found or v_periodo.estado = 'cerrado' then
    return 0;
  end if;
  v_ultimo_dia := extract(day from (p_periodo + interval '1 month' - interval '1 day'))::integer;

  for v_servicio in
    select s.*, c.moneda as moneda_cuenta
    from public.servicios_fijos s
    left join public.cuentas c on c.id = s.cuenta_id
    where s.usuario_id = v_periodo.usuario_id
      and s.activo and s.archivado_at is null
      and (p_servicio_id is null or s.id = p_servicio_id)
      and not exists (
        select 1 from public.movimientos m
        where m.servicio_id = s.id and m.periodo_servicio = p_periodo
      )
    order by s.created_at, s.nombre
  loop
    select * into v_cobro from public.fn_cobro_servicio(v_servicio.id, p_periodo);
    continue when not found or v_cobro.pesos is null;

    select cm.id into v_categoria_id
    from public.categorias_mensuales cm
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    where fm.periodo_id = v_periodo.id and not fm.convertido
      and cm.plantilla_id = v_servicio.categoria_plantilla_id
    order by cm.created_at
    limit 1;
    if v_categoria_id is null then
      v_categoria_id := public.fn_categoria_de_servicios(v_periodo.id, v_servicio.nombre);
    end if;

    insert into public.movimientos
      (usuario_id, categoria_mensual_id, descripcion, monto, monto_teorico, fecha_transaccion,
       medio_pago, cuenta_id, moneda, monto_original, cotizacion, tipo_cotizacion,
       servicio_id, periodo_servicio)
    values
      (v_periodo.usuario_id, v_categoria_id, trim(v_servicio.nombre), v_cobro.pesos, v_cobro.pesos,
       p_periodo + (least(v_servicio.dia_cobro, v_ultimo_dia) - 1), v_servicio.medio_pago,
       -- De una cuenta en dolares no puede salir un pago en pesos.
       case when v_servicio.moneda_cuenta = 'USD' and v_cobro.moneda <> 'USD'
            then null else v_servicio.cuenta_id end,
       v_cobro.moneda, case when v_cobro.moneda = 'USD' then v_cobro.monto end,
       v_cobro.cotizacion, v_cobro.tipo_cotizacion, v_servicio.id, p_periodo);
    v_cobrados := v_cobrados + 1;
  end loop;
  return v_cobrados;
end
$$;

comment on function public.liquidar_servicios_periodo(date, uuid) is
  'Descuenta los servicios fijos de un mes abierto. Idempotente por (servicio_id, periodo_servicio).';

-- Pone al dia los cobros ya hechos en meses abiertos despues de cambiar el monto.
-- Los que la persona corrigio a mano (monto <> monto_teorico) quedan como estan.
create function public.fn_actualizar_cobros_servicio(p_servicio_id uuid, p_desde date)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_mov record;
  v_cobro record;
begin
  for v_mov in
    select m.id, m.periodo_servicio, c.moneda as moneda_cuenta
    from public.movimientos m
    join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    join public.periodos_mes pm on pm.id = fm.periodo_id
    left join public.cuentas c on c.id = m.cuenta_id
    where m.servicio_id = p_servicio_id and m.periodo_servicio >= p_desde
      and pm.estado <> 'cerrado' and m.monto = m.monto_teorico
  loop
    select * into v_cobro from public.fn_cobro_servicio(p_servicio_id, v_mov.periodo_servicio);
    if v_cobro.pesos is null then
      raise exception 'Falta la cotización del dólar. Cargala en Ajustes y volvé a intentar.';
    end if;
    update public.movimientos
    set monto = v_cobro.pesos, monto_teorico = v_cobro.pesos, moneda = v_cobro.moneda,
        monto_original = case when v_cobro.moneda = 'USD' then v_cobro.monto end,
        cotizacion = v_cobro.cotizacion, tipo_cotizacion = v_cobro.tipo_cotizacion,
        cuenta_id = case when v_mov.moneda_cuenta = 'USD' and v_cobro.moneda <> 'USD'
                         then null else cuenta_id end
    where id = v_mov.id;
  end loop;
end
$$;

revoke execute on function
  public.fn_seguir_gasto_servicios(),
  public.fn_cobro_servicio(uuid, date),
  public.fn_categoria_de_servicios(uuid, text),
  public.liquidar_servicios_periodo(date, uuid),
  public.fn_actualizar_cobros_servicio(uuid, date)
from public, anon, authenticated;

-- Igual que en 20261219000001, mas la llamada a liquidar_servicios_periodo.
create or replace function public.liquidar_suscripciones_periodo(p_periodo date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
  v_periodo_estado public.estado_periodo;
  v_ultimo_dia integer;
  v_insertados integer := 0;
  v_cotizacion numeric(14, 4);
  v_tipo_cotizacion text;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  p_periodo := date_trunc('month', p_periodo)::date;
  v_ultimo_dia := extract(day from (p_periodo + interval '1 month' - interval '1 day'))::integer;

  select id, estado into v_periodo_id, v_periodo_estado
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo = p_periodo;

  if v_periodo_id is null then
    return 0;
  end if;

  if v_periodo_estado = 'cerrado' then
    raise exception 'El periodo % está cerrado y no admite liquidación de suscripciones',
      to_char(p_periodo, 'YYYY-MM');
  end if;

  -- Los servicios fijos (alquiler, etc.) se cobran en el mismo momento.
  perform public.liquidar_servicios_periodo(p_periodo);

  select c.valor, c.tipo into v_cotizacion, v_tipo_cotizacion
  from public.cotizaciones_usuario c
  where c.usuario_id = v_usuario_id and c.tipo in ('tarjeta', 'oficial')
  order by (c.tipo = 'tarjeta') desc
  limit 1;

  insert into public.movimientos (
    usuario_id,
    categoria_mensual_id,
    descripcion,
    monto,
    fecha_transaccion,
    medio_pago,
    monto_teorico,
    ajustado_manualmente,
    suscripcion_id,
    periodo_suscripcion,
    moneda,
    monto_original,
    cotizacion,
    tipo_cotizacion
  )
  select distinct on (s.id)
    v_usuario_id,
    cm.id,
    s.nombre || ' (suscripción)',
    case when s.moneda = 'USD' then round(s.monto * v_cotizacion, 2) else s.monto end,
    p_periodo + (least(s.dia_vencimiento, v_ultimo_dia) - 1),
    'credito',
    case when s.moneda = 'USD' then round(s.monto * v_cotizacion, 2) else s.monto end,
    false,
    s.id,
    p_periodo,
    s.moneda,
    case when s.moneda = 'USD' then s.monto end,
    case when s.moneda = 'USD' then v_cotizacion end,
    case when s.moneda = 'USD' then v_tipo_cotizacion end
  from public.suscripciones s
  join public.categorias_mensuales cm
    on cm.plantilla_id = s.categoria_plantilla_id
  join public.fondos_mensuales fm
    on fm.id = cm.fondo_mensual_id
   and fm.periodo_id = v_periodo_id
  where s.usuario_id = v_usuario_id
    and s.activa = true
    and (s.moneda = 'ARS' or v_cotizacion is not null)
    and public.suscripcion_aplica_en_periodo(s.frecuencia, s.mes_cobro_anual, p_periodo)
  order by s.id, cm.created_at
  on conflict (suscripcion_id, periodo_suscripcion) where suscripcion_id is not null
  do nothing;

  get diagnostics v_insertados = row_count;
  return v_insertados;
end;
$$;

revoke execute on function public.liquidar_suscripciones_periodo(date) from public, anon;
grant execute on function public.liquidar_suscripciones_periodo(date) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Crear, cambiar el monto y eliminar
-- -----------------------------------------------------------------------------
create function public.fn_validar_monto_servicio(p_monto numeric, p_moneda text, p_desde date)
returns void language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_monto is null or round(p_monto, 2) <= 0 then
    raise exception 'El monto debe ser mayor a 0.';
  end if;
  if p_moneda is null or p_moneda not in ('ARS', 'USD') then
    raise exception 'La moneda tiene que ser pesos o dólares.';
  end if;
  if p_desde is null or extract(day from p_desde) <> 1 then
    raise exception 'Elegí desde qué mes vale.';
  end if;
  if p_desde < public.mes_actual() then
    raise exception 'Los meses anteriores no se cambian: elegí este mes o uno que viene.';
  end if;
end
$$;
revoke execute on function public.fn_validar_monto_servicio(numeric, text, date)
  from public, anon, authenticated;

create function public.crear_servicio(
  p_nombre text,
  p_monto numeric,
  p_moneda text,
  p_desde date,
  p_dia_cobro integer,
  p_medio_pago public.medio_pago,
  p_cuenta_id uuid default null,
  p_categoria_plantilla_id uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_id uuid;
  v_periodo date;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  perform public.fn_validar_monto_servicio(p_monto, p_moneda, p_desde);
  if p_cuenta_id is not null and not public.es_cuenta_propia(p_cuenta_id) then
    raise exception 'La cuenta no existe o no es tuya';
  end if;
  if p_categoria_plantilla_id is not null
     and not public.es_categoria_plantilla_propia(p_categoria_plantilla_id) then
    raise exception 'La categoría no existe o no es tuya';
  end if;

  insert into public.servicios_fijos
    (usuario_id, nombre, dia_cobro, medio_pago, cuenta_id, categoria_plantilla_id)
  values (v_usuario_id, trim(p_nombre), p_dia_cobro, p_medio_pago, p_cuenta_id,
          p_categoria_plantilla_id)
  returning id into v_id;
  insert into public.servicios_montos (servicio_id, desde, monto, moneda)
  values (v_id, p_desde, round(p_monto, 2), p_moneda);

  -- Si el mes ya esta armado se descuenta ahora.
  for v_periodo in
    select periodo from public.periodos_mes
    where usuario_id = v_usuario_id and periodo >= p_desde and estado <> 'cerrado'
    order by periodo
  loop
    perform public.liquidar_servicios_periodo(v_periodo, v_id);
  end loop;
  return v_id;
end
$$;

comment on function public.crear_servicio(text, numeric, text, date, integer, public.medio_pago, uuid, uuid) is
  'Crea un servicio fijo y lo descuenta de los meses abiertos desde p_desde.';

create function public.cambiar_monto_servicio(
  p_servicio_id uuid, p_monto numeric, p_moneda text, p_desde date
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.fn_validar_monto_servicio(p_monto, p_moneda, p_desde);
  perform 1 from public.servicios_fijos
  where id = p_servicio_id and usuario_id = (select auth.uid()) and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró el servicio.';
  end if;

  insert into public.servicios_montos (servicio_id, desde, monto, moneda)
  values (p_servicio_id, p_desde, round(p_monto, 2), p_moneda)
  on conflict (servicio_id, desde) do update
    set monto = excluded.monto, moneda = excluded.moneda;
  perform public.fn_actualizar_cobros_servicio(p_servicio_id, p_desde);
end
$$;

comment on function public.cambiar_monto_servicio(uuid, numeric, text, date) is
  'Cambia el monto desde un mes (el actual o uno futuro). No toca los anteriores ni los corregidos a mano.';

create function public.cancelar_cambio_servicio(p_servicio_id uuid, p_desde date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.servicios_fijos
  where id = p_servicio_id and usuario_id = (select auth.uid()) and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró el servicio.';
  end if;
  if p_desde <= public.mes_actual() or not exists (
    select 1 from public.servicios_montos where servicio_id = p_servicio_id and desde < p_desde
  ) then
    raise exception 'Solo se puede cancelar un cambio que todavía no empezó.';
  end if;
  delete from public.servicios_montos where servicio_id = p_servicio_id and desde = p_desde;
  perform public.fn_actualizar_cobros_servicio(p_servicio_id, p_desde);
end
$$;

comment on function public.cancelar_cambio_servicio(uuid, date) is
  'Cancela un cambio de monto programado para un mes futuro.';

create function public.eliminar_servicio(p_servicio_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.servicios_fijos
  where id = p_servicio_id and usuario_id = (select auth.uid()) and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró el servicio.';
  end if;
  if exists (select 1 from public.movimientos where servicio_id = p_servicio_id) then
    update public.servicios_fijos set archivado_at = now(), activo = false
    where id = p_servicio_id;
  else
    delete from public.servicios_fijos where id = p_servicio_id;
  end if;
end
$$;

comment on function public.eliminar_servicio(uuid) is
  'Deja de cobrar un servicio. Los cobros ya hechos no cambian.';

revoke execute on function
  public.crear_servicio(text, numeric, text, date, integer, public.medio_pago, uuid, uuid),
  public.cambiar_monto_servicio(uuid, numeric, text, date),
  public.cancelar_cambio_servicio(uuid, date),
  public.eliminar_servicio(uuid)
from public, anon;
grant execute on function
  public.crear_servicio(text, numeric, text, date, integer, public.medio_pago, uuid, uuid),
  public.cambiar_monto_servicio(uuid, numeric, text, date),
  public.cancelar_cambio_servicio(uuid, date),
  public.eliminar_servicio(uuid)
to authenticated;
