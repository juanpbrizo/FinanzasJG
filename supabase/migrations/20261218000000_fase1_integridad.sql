-- =============================================================================
-- app-finanzas :: Fase 1 de correcciones — integridad de datos
-- =============================================================================
-- 1. Suscripciones idempotentes: cada cobro queda vinculado a su suscripcion y
--    periodo con un indice unico, asi init/sync nunca lo duplican. Se limpian
--    los duplicados ya creados en periodos abiertos.
-- 2. Cierre de mes real (Regla R5): un periodo cerrado no admite altas, cambios
--    ni bajas en ingresos, fondos, categorias, movimientos ni transferencias, y
--    solo se reabre con la RPC `reabrir_periodo`.
-- 3. Cargos sin categoria: no se puede borrar una categoria de plantilla que
--    usan suscripciones activas o compras con cuotas pendientes, y la vista
--    `v_cargos_sin_categoria` lista los que ya quedaron sin categoria.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Suscripciones: vinculo movimiento -> suscripcion + periodo
-- -----------------------------------------------------------------------------
alter table public.movimientos
  add column if not exists suscripcion_id uuid
    references public.suscripciones (id) on delete set null,
  add column if not exists periodo_suscripcion date;

alter table public.movimientos
  drop constraint if exists movimientos_suscripcion_periodo_chk;
alter table public.movimientos
  add constraint movimientos_suscripcion_periodo_chk
    check (suscripcion_id is null or periodo_suscripcion is not null);

comment on column public.movimientos.suscripcion_id is
  'Suscripcion que origino este cobro (null en gastos sueltos y cuotas).';
comment on column public.movimientos.periodo_suscripcion is
  'Periodo (dia 1) al que corresponde el cobro de la suscripcion. Clave de idempotencia.';

-- Backfill y limpieza. Se desactiva el trigger de periodo cerrado solo para
-- etiquetar filas historicas (no cambia montos). Los duplicados de periodos
-- cerrados NO se borran: quedan sin etiquetar como registro historico.
alter table public.movimientos disable trigger tr_bloquear_cambios_movimientos_cerrado;

with candidatos as (
  select
    m.id,
    s.id as suscripcion_id,
    pm.periodo,
    row_number() over (
      partition by s.id, pm.periodo
      order by m.created_at, m.id
    ) as orden
  from public.movimientos m
  join public.suscripciones s
    on s.usuario_id = m.usuario_id
   and m.descripcion = s.nombre || ' (suscripción)'
  join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
  join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join public.periodos_mes pm on pm.id = fm.periodo_id
  where m.compra_cuota_id is null
    and m.suscripcion_id is null
)
update public.movimientos m
set suscripcion_id = c.suscripcion_id,
    periodo_suscripcion = c.periodo
from candidatos c
where c.id = m.id
  and c.orden = 1;

alter table public.movimientos enable trigger tr_bloquear_cambios_movimientos_cerrado;

-- Borra los duplicados (2do, 3ro, ...) de periodos NO cerrados.
do $$
declare
  v_borrados integer;
begin
  with duplicados as (
    select m.id
    from public.movimientos m
    join public.suscripciones s
      on s.usuario_id = m.usuario_id
     and m.descripcion = s.nombre || ' (suscripción)'
    join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    join public.periodos_mes pm on pm.id = fm.periodo_id
    where m.compra_cuota_id is null
      and m.suscripcion_id is null
      and pm.estado <> 'cerrado'
      and exists (
        select 1 from public.movimientos orig
        where orig.suscripcion_id = s.id
          and orig.periodo_suscripcion = pm.periodo
      )
  )
  delete from public.movimientos m
  using duplicados d
  where d.id = m.id;

  get diagnostics v_borrados = row_count;
  raise notice 'Cobros de suscripciones duplicados eliminados: %', v_borrados;
end
$$;

create unique index if not exists movimientos_suscripcion_periodo_uq
  on public.movimientos (suscripcion_id, periodo_suscripcion)
  where suscripcion_id is not null;

-- Liquidacion idempotente. Ademas:
--   * el dia de cobro se ajusta al ultimo dia del mes (31 en febrero -> 28/29),
--   * devuelve el total insertado (antes devolvia solo la ultima iteracion).
create or replace function public.liquidar_suscripciones_periodo(p_periodo date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
  v_periodo_estado public.estado_periodo;
  v_ultimo_dia integer;
  v_insertados integer := 0;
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
    periodo_suscripcion
  )
  select distinct on (s.id)
    v_usuario_id,
    cm.id,
    s.nombre || ' (suscripción)',
    s.monto,
    p_periodo + (least(s.dia_vencimiento, v_ultimo_dia) - 1),
    'credito',
    s.monto,
    false,
    s.id,
    p_periodo
  from public.suscripciones s
  join public.categorias_mensuales cm
    on cm.plantilla_id = s.categoria_plantilla_id
  join public.fondos_mensuales fm
    on fm.id = cm.fondo_mensual_id
   and fm.periodo_id = v_periodo_id
  where s.usuario_id = v_usuario_id
    and s.activa = true
    and public.suscripcion_aplica_en_periodo(s.frecuencia, s.mes_cobro_anual, p_periodo)
  order by s.id, cm.created_at
  on conflict (suscripcion_id, periodo_suscripcion) where suscripcion_id is not null
  do nothing;

  get diagnostics v_insertados = row_count;
  return v_insertados;
end;
$$;

comment on function public.liquidar_suscripciones_periodo(date) is
  'Inserta los cobros de suscripciones activas de un periodo. Idempotente por (suscripcion_id, periodo_suscripcion).';

revoke execute on function public.liquidar_suscripciones_periodo(date) from public, anon;
grant execute on function public.liquidar_suscripciones_periodo(date) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Cierre de mes (Regla R5)
-- -----------------------------------------------------------------------------
-- Helper: estado del periodo; null si el periodo ya no es visible (por ejemplo
-- durante un borrado en cascada desde periodos_mes o desde auth.users).
create or replace function public.estado_de_periodo(p_periodo_id uuid)
returns public.estado_periodo language sql stable security definer set search_path = '' as $$
  select estado from public.periodos_mes where id = p_periodo_id;
$$;

revoke execute on function public.estado_de_periodo(uuid) from public, anon;

-- True cuando un UPDATE solo pone en null `plantilla_id` (ON DELETE SET NULL al
-- borrar la plantilla). Eso no altera el mes y debe permitirse aunque este cerrado.
create or replace function public.solo_desvincula_plantilla(p_old jsonb, p_new jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select (p_new ->> 'plantilla_id') is null
     and (p_old - 'plantilla_id') = (p_new - 'plantilla_id');
$$;

revoke execute on function public.solo_desvincula_plantilla(jsonb, jsonb) from public, anon;

-- 2.1 ingresos
create or replace function public.fn_bloquear_cambios_ingresos_cerrado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE')
     and public.estado_de_periodo(new.periodo_id) = 'cerrado' then
    raise exception 'No se puede modificar un ingreso en un periodo cerrado';
  end if;

  if tg_op in ('UPDATE', 'DELETE')
     and public.estado_de_periodo(old.periodo_id) = 'cerrado' then
    raise exception 'No se puede modificar un ingreso en un periodo cerrado';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

drop trigger if exists tr_bloquear_cambios_ingresos_cerrado on public.ingresos;
create trigger tr_bloquear_cambios_ingresos_cerrado
before insert or update or delete on public.ingresos
for each row
execute function public.fn_bloquear_cambios_ingresos_cerrado();

-- 2.2 fondos_mensuales
create or replace function public.fn_bloquear_cambios_fondos_cerrado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and public.solo_desvincula_plantilla(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;

  if tg_op in ('INSERT', 'UPDATE')
     and public.estado_de_periodo(new.periodo_id) = 'cerrado' then
    raise exception 'No se puede modificar un fondo en un periodo cerrado';
  end if;

  if tg_op in ('UPDATE', 'DELETE')
     and public.estado_de_periodo(old.periodo_id) = 'cerrado' then
    raise exception 'No se puede modificar un fondo en un periodo cerrado';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

drop trigger if exists tr_bloquear_cambios_fondos_cerrado on public.fondos_mensuales;
create trigger tr_bloquear_cambios_fondos_cerrado
before insert or update or delete on public.fondos_mensuales
for each row
execute function public.fn_bloquear_cambios_fondos_cerrado();

-- 2.3 categorias_mensuales (antes no tenia ningun bloqueo)
create or replace function public.fn_bloquear_cambios_categorias_cerrado()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_estado public.estado_periodo;
begin
  if tg_op = 'UPDATE'
     and public.solo_desvincula_plantilla(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    select pm.estado into v_estado
    from public.fondos_mensuales fm
    join public.periodos_mes pm on pm.id = fm.periodo_id
    where fm.id = new.fondo_mensual_id;

    if v_estado = 'cerrado' then
      raise exception 'No se puede modificar una categoría en un periodo cerrado';
    end if;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    select pm.estado into v_estado
    from public.fondos_mensuales fm
    join public.periodos_mes pm on pm.id = fm.periodo_id
    where fm.id = old.fondo_mensual_id;

    if v_estado = 'cerrado' then
      raise exception 'No se puede modificar una categoría en un periodo cerrado';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

drop trigger if exists tr_bloquear_cambios_categorias_cerrado on public.categorias_mensuales;
create trigger tr_bloquear_cambios_categorias_cerrado
before insert or update or delete on public.categorias_mensuales
for each row
execute function public.fn_bloquear_cambios_categorias_cerrado();

-- 2.4 transferencias_fondos
create or replace function public.fn_bloquear_cambios_transferencias_cerrado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE')
     and public.estado_de_periodo(new.periodo_id) = 'cerrado' then
    raise exception 'No se puede modificar una transferencia en un periodo cerrado';
  end if;

  if tg_op in ('UPDATE', 'DELETE')
     and public.estado_de_periodo(old.periodo_id) = 'cerrado' then
    raise exception 'No se puede modificar una transferencia en un periodo cerrado';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

drop trigger if exists tr_bloquear_cambios_transferencias_cerrado on public.transferencias_fondos;
create trigger tr_bloquear_cambios_transferencias_cerrado
before insert or update or delete on public.transferencias_fondos
for each row
execute function public.fn_bloquear_cambios_transferencias_cerrado();

-- 2.5 periodos_mes: el estado 'cerrado' solo se revierte con reabrir_periodo(),
--     y un periodo cerrado no se puede borrar (salvo al borrar la cuenta).
create or replace function public.fn_proteger_periodo_cerrado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.estado = 'cerrado' then
    if new.estado = 'cerrado'
       and new.periodo = old.periodo
       and new.usuario_id = old.usuario_id then
      return new;
    end if;

    if coalesce(current_setting('app.reabrir_periodo', true), '') <> 'on'
       or new.periodo <> old.periodo
       or new.usuario_id <> old.usuario_id then
      raise exception 'El periodo % está cerrado. Usá "Reabrir mes" para modificarlo.',
        to_char(old.periodo, 'YYYY-MM');
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' and old.estado = 'cerrado'
     and exists (select 1 from auth.users u where u.id = old.usuario_id) then
    raise exception 'No se puede borrar el periodo cerrado %',
      to_char(old.periodo, 'YYYY-MM');
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

drop trigger if exists tr_proteger_periodo_cerrado on public.periodos_mes;
create trigger tr_proteger_periodo_cerrado
before update or delete on public.periodos_mes
for each row
execute function public.fn_proteger_periodo_cerrado();

create or replace function public.reabrir_periodo(p_periodo date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  select id into v_periodo_id
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo = p_periodo;

  if v_periodo_id is null then
    raise exception 'Periodo no encontrado o sin permiso';
  end if;

  perform set_config('app.reabrir_periodo', 'on', true);

  update public.periodos_mes
  set estado = 'activo'
  where id = v_periodo_id;

  perform set_config('app.reabrir_periodo', 'off', true);
end
$$;

comment on function public.reabrir_periodo(date) is
  'Unica via para sacar un periodo del estado cerrado.';

revoke execute on function public.reabrir_periodo(date) from public, anon;
grant execute on function public.reabrir_periodo(date) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Cargos sin categoria
-- -----------------------------------------------------------------------------
-- No se puede borrar una categoria de plantilla que usan suscripciones activas
-- o compras con cuotas por vencer. Al borrar la cuenta (auth.users ya no tiene
-- la fila) no se bloquea.
create or replace function public.fn_proteger_categoria_plantilla_en_uso()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_usos text;
begin
  select string_agg(uso, ', ' order by uso) into v_usos
  from (
    select 'suscripción "' || s.nombre || '"' as uso
    from public.suscripciones s
    join auth.users u on u.id = s.usuario_id
    where s.categoria_plantilla_id = old.id
      and s.activa = true
    union all
    select 'compra "' || cc.descripcion || '"'
    from public.compras_cuotas cc
    join public.tarjetas_credito tc on tc.id = cc.tarjeta_id
    join auth.users u on u.id = tc.usuario_id
    where cc.categoria_plantilla_id = old.id
      and (cc.primer_periodo_impacto
           + make_interval(months => cc.cantidad_cuotas - 1))::date
          >= date_trunc('month', current_date)::date
  ) usos;

  if v_usos is not null then
    raise exception 'No se puede borrar la categoría "%": la usan %. Reasignalas a otra categoría primero.',
      old.nombre, v_usos;
  end if;

  return old;
end
$$;

drop trigger if exists tr_proteger_categoria_plantilla_en_uso on public.categorias_plantilla;
create trigger tr_proteger_categoria_plantilla_en_uso
before delete on public.categorias_plantilla
for each row
execute function public.fn_proteger_categoria_plantilla_en_uso();

-- Lista lo que hoy no se cobra en ningun mes por no tener categoria.
drop view if exists public.v_cargos_sin_categoria;
create view public.v_cargos_sin_categoria
with (security_invoker = true) as
select
  'suscripcion'::text as tipo,
  s.id,
  s.nombre            as descripcion,
  s.tarjeta_id,
  s.monto
from public.suscripciones s
where s.activa = true
  and s.categoria_plantilla_id is null
union all
select
  'compra'::text,
  cc.id,
  cc.descripcion,
  cc.tarjeta_id,
  cc.monto_total
from public.compras_cuotas cc
where cc.categoria_plantilla_id is null
  and (cc.primer_periodo_impacto + make_interval(months => cc.cantidad_cuotas - 1))::date
      >= date_trunc('month', current_date)::date;

comment on view public.v_cargos_sin_categoria is
  'Suscripciones activas y compras con cuotas pendientes que no se liquidan por no tener categoria.';

grant select on public.v_cargos_sin_categoria to authenticated;
