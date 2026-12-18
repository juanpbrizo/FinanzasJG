-- F1: gastos y suscripciones en dolares.
-- `movimientos.monto` sigue siendo SIEMPRE en pesos: todo el presupuesto, los
-- fondos y los reportes funcionan igual. Para un gasto en dolares se guarda
-- ademas el monto original, la cotizacion usada y de que tipo era.

-- 1. Cotizaciones de referencia de cada usuario (la app las actualiza desde
--    dolarapi.com o se cargan a mano).
create table if not exists public.cotizaciones_usuario (
  usuario_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo           text not null check (tipo in ('oficial', 'mep', 'tarjeta', 'blue')),
  valor          numeric(14, 4) not null check (valor > 0),
  actualizado_en timestamptz not null default now(),
  primary key (usuario_id, tipo)
);

comment on table public.cotizaciones_usuario is
  'Ultima cotizacion del dolar (pesos por dolar) de cada tipo, por usuario. La usan las suscripciones en dolares.';

alter table public.cotizaciones_usuario enable row level security;

drop policy if exists "cotizaciones_usuario propias" on public.cotizaciones_usuario;
create policy "cotizaciones_usuario propias" on public.cotizaciones_usuario
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

grant select, insert, update, delete on public.cotizaciones_usuario to authenticated;

-- 2. Moneda en los movimientos.
alter table public.movimientos
  add column if not exists moneda text not null default 'ARS',
  add column if not exists monto_original numeric(14, 2),
  add column if not exists cotizacion numeric(14, 4),
  add column if not exists tipo_cotizacion text;

comment on column public.movimientos.moneda is 'Moneda en que se pago: ARS o USD. monto siempre esta en pesos.';
comment on column public.movimientos.monto_original is 'Monto en la moneda original (solo USD).';
comment on column public.movimientos.cotizacion is 'Pesos por dolar usados para convertir (solo USD).';

alter table public.movimientos drop constraint if exists movimientos_moneda_chk;
alter table public.movimientos
  add constraint movimientos_moneda_chk check (
    (moneda = 'ARS' and monto_original is null and cotizacion is null and tipo_cotizacion is null)
    or
    (moneda = 'USD'
     and monto_original > 0
     and cotizacion > 0
     and tipo_cotizacion in ('oficial', 'mep', 'tarjeta', 'blue', 'manual')
     and abs(monto - round(monto_original * cotizacion, 2)) <= 0.01)
  );

-- 3. Suscripciones en dolares: `monto` queda en la moneda de la suscripcion.
alter table public.suscripciones
  add column if not exists moneda text not null default 'ARS';

alter table public.suscripciones drop constraint if exists suscripciones_moneda_chk;
alter table public.suscripciones
  add constraint suscripciones_moneda_chk check (moneda in ('ARS', 'USD'));

comment on column public.suscripciones.moneda is
  'Moneda del monto. Las de USD se pasan a pesos al liquidar con la cotizacion "tarjeta" del usuario (o la oficial si no hay).';

-- 4. Liquidacion: convierte las suscripciones en dolares. Si el usuario no
--    tiene ninguna cotizacion cargada, esas suscripciones se saltean (la app
--    avisa) en vez de cobrarse en pesos por error.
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

-- 5. El comprometido de las tarjetas pasa las suscripciones en dolares a pesos.
create or replace view public.v_resumen_tarjetas
with (security_invoker = true) as
with comprometido_cuotas as (
  select tarjeta_id, sum(monto) as comprometido
  from public.v_cuotas_detalle
  where not pagada
  group by tarjeta_id
),
comprometido_suscripciones as (
  select
    s.tarjeta_id,
    sum(
      case when s.moneda = 'USD'
        then round(s.monto * coalesce((
          select c.valor from public.cotizaciones_usuario c
          where c.usuario_id = s.usuario_id and c.tipo in ('tarjeta', 'oficial')
          order by (c.tipo = 'tarjeta') desc
          limit 1
        ), 0), 2)
        else s.monto
      end
    ) as comprometido
  from public.suscripciones s
  where s.activa = true
  group by s.tarjeta_id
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

grant select on public.v_resumen_tarjetas to authenticated;
