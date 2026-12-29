-- =============================================================================
-- app-finanzas :: Ingresos en pesos o dolares y evolucion del salario
-- =============================================================================
-- * Un ingreso puede cargarse en dolares. `monto` sigue SIEMPRE en pesos (como
--   en los gastos), asi que el resumen del mes no cambia.
-- * Cambiar un ingreso fijo vale para ese mes y los siguientes ya armados.
-- * Los salarios viejos se guardan aparte: solo sirven para la evolucion y no
--   tocan la plata disponible.
--
-- Solo agrega columnas con valor por defecto y una tabla: los ingresos ya
-- cargados quedan igual, en pesos.
--
-- Redefine v_saldos_cuentas y validar_cuenta_ingreso (de 20261219000002). NO
-- toca inicializar_periodo ni v_resumen_periodo.

-- -----------------------------------------------------------------------------
-- 1. Moneda del ingreso
-- -----------------------------------------------------------------------------
alter table public.ingresos
  add column moneda text not null default 'ARS',
  add column monto_original numeric(14, 2),
  add column cotizacion numeric(14, 4),
  add column tipo_cotizacion text,
  add constraint ingresos_moneda_chk check (
    (moneda = 'ARS' and monto_original is null and cotizacion is null and tipo_cotizacion is null)
    or
    (moneda = 'USD'
     and monto_original is not null and monto_original > 0
     and cotizacion is not null and cotizacion > 0
     and tipo_cotizacion is not null
     and tipo_cotizacion in ('oficial', 'mep', 'tarjeta', 'blue', 'manual')
     and abs(monto - round(monto_original * cotizacion, 2)) <= 0.01)
  );

comment on column public.ingresos.es_fijo is
  'true = salario u otro ingreso fijo: se copia al armar el mes siguiente. false = extra.';
comment on column public.ingresos.moneda is 'Moneda en que se cobro: ARS o USD. monto siempre esta en pesos.';

-- -----------------------------------------------------------------------------
-- 2. Ingresos fijos en dolares al armar el mes, y cuentas en dolares
-- -----------------------------------------------------------------------------
-- inicializar_periodo copia descripcion y monto en pesos de cada ingreso fijo.
-- Si el original era en dolares, la copia tambien lo es y se pasa a pesos con la
-- cotizacion de hoy. Se resuelve aca para no volver a definir esa funcion.
create or replace function public.validar_cuenta_ingreso()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_mes public.periodos_mes%rowtype;
  v_original public.ingresos%rowtype;
  v_cuenta record;
  v_valor numeric;
begin
  select * into v_mes from public.periodos_mes pm where pm.id = new.periodo_id;

  -- inicializado_at = now() solo dentro de la transaccion que arma el mes: un
  -- ingreso en pesos cargado a mano despues nunca pasa a dolares.
  if tg_op = 'INSERT' and new.es_fijo and new.moneda = 'ARS' and v_mes.inicializado_at = now() then
    select i.* into v_original
    from public.ingresos i
    join public.periodos_mes pm on pm.id = i.periodo_id
    where pm.usuario_id = v_mes.usuario_id
      and pm.periodo = (
        select max(p.periodo) from public.periodos_mes p
        where p.usuario_id = v_mes.usuario_id and p.periodo < v_mes.periodo
      )
      and i.es_fijo
      and i.moneda = 'USD'
      and i.descripcion = new.descripcion
      and i.monto = new.monto
    limit 1;

    if found then
      -- Una cotizacion escrita a mano se conserva; el resto se actualiza.
      select c.valor into v_valor
      from public.cotizaciones_usuario c
      where c.usuario_id = v_mes.usuario_id and c.tipo = v_original.tipo_cotizacion;

      new.moneda := 'USD';
      new.monto_original := v_original.monto_original;
      new.tipo_cotizacion := v_original.tipo_cotizacion;
      new.cotizacion := coalesce(v_valor, v_original.cotizacion);
      new.monto := round(new.monto_original * new.cotizacion, 2);
      new.cuenta_id := coalesce(new.cuenta_id, v_original.cuenta_id);
    end if;
  end if;

  -- Los ingresos fijos que se copian al abrir un mes conservan la cuenta.
  if tg_op = 'INSERT' and new.cuenta_id is null and new.es_fijo then
    select i.cuenta_id into new.cuenta_id
    from public.ingresos i
    join public.periodos_mes pm on pm.id = i.periodo_id
    where pm.usuario_id = v_mes.usuario_id
      and i.es_fijo
      and i.descripcion = new.descripcion
      and i.moneda = new.moneda
      and i.cuenta_id is not null
      and i.periodo_id <> new.periodo_id
    order by pm.periodo desc
    limit 1;
  end if;

  if new.cuenta_id is null then
    return new;
  end if;
  select c.usuario_id, c.moneda into v_cuenta from public.cuentas c where c.id = new.cuenta_id;
  if v_cuenta.usuario_id is distinct from v_mes.usuario_id then
    raise exception 'La cuenta no existe o no es tuya' using errcode = '42501';
  end if;
  if v_cuenta.moneda = 'USD' and new.moneda <> 'USD' then
    raise exception 'Una cuenta en dólares solo acepta ingresos en dólares' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.validar_cuenta_ingreso() from public, anon;

drop trigger tr_validar_cuenta_ingreso on public.ingresos;
create trigger tr_validar_cuenta_ingreso
before insert or update of cuenta_id, periodo_id, moneda on public.ingresos
for each row execute function public.validar_cuenta_ingreso();

-- Igual que antes, pero en una cuenta en dolares los ingresos cuentan por su
-- monto en dolares (como ya pasaba con los gastos).
create or replace view public.v_saldos_cuentas
with (security_invoker = true) as
select
  c.id as cuenta_id,
  c.nombre,
  c.tipo,
  c.moneda,
  c.activa,
  c.saldo_inicial,
  c.fecha_saldo_inicial,
  c.saldo_inicial
    + coalesce((
        select sum(case when c.moneda = 'USD' then i.monto_original else i.monto end)
        from public.ingresos i
        where i.cuenta_id = c.id and i.fecha >= c.fecha_saldo_inicial
      ), 0)
    - coalesce((
        select sum(case when c.moneda = 'USD' then m.monto_original else m.monto end)
        from public.movimientos m
        where m.cuenta_id = c.id and m.fecha_transaccion >= c.fecha_saldo_inicial
      ), 0)
    + coalesce((
        select sum(coalesce(t.monto_destino, t.monto)) from public.movimientos_cuenta t
        where t.hacia_cuenta_id = c.id and t.fecha >= c.fecha_saldo_inicial
      ), 0)
    - coalesce((
        select sum(t.monto) from public.movimientos_cuenta t
        where t.desde_cuenta_id = c.id and t.fecha >= c.fecha_saldo_inicial
      ), 0)
    as saldo
from public.cuentas c;

-- -----------------------------------------------------------------------------
-- 3. Aumentos: el cambio vale para ese mes y los siguientes
-- -----------------------------------------------------------------------------
-- Los meses que todavia no se armaron copian del ultimo, asi que solo hay que
-- cambiar los que ya existen. Se frena en el primer mes donde ese ingreso tenia
-- otro monto (un aumento posterior) o no estaba. Los meses cerrados no se tocan.
create function public.editar_ingreso_fijo(
  p_ingreso_id uuid,
  p_descripcion text,
  p_monto numeric,
  p_fecha date,
  p_moneda text default 'ARS',
  p_monto_original numeric default null,
  p_cotizacion numeric default null,
  p_tipo_cotizacion text default null,
  p_cuenta_id uuid default null
)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_viejo public.ingresos%rowtype;
  v_periodo date;
  v_mes record;
  v_otro public.ingresos%rowtype;
  v_cotizacion numeric;
  v_cambiados integer := 0;
begin
  select i.* into v_viejo from public.ingresos i where i.id = p_ingreso_id for update;
  if not found then
    raise exception 'No se encontró el ingreso.';
  end if;
  select pm.periodo into v_periodo from public.periodos_mes pm where pm.id = v_viejo.periodo_id;

  update public.ingresos set
    descripcion = trim(p_descripcion), monto = p_monto, fecha = p_fecha, es_fijo = true,
    moneda = p_moneda, monto_original = p_monto_original, cotizacion = p_cotizacion,
    tipo_cotizacion = p_tipo_cotizacion, cuenta_id = p_cuenta_id
  where id = p_ingreso_id;

  if not v_viejo.es_fijo then
    return 0;
  end if;

  for v_mes in
    select pm.id, pm.estado from public.periodos_mes pm
    where pm.usuario_id = (select auth.uid()) and pm.periodo > v_periodo
    order by pm.periodo
  loop
    select i.* into v_otro
    from public.ingresos i
    where i.periodo_id = v_mes.id and i.es_fijo
      and i.descripcion = v_viejo.descripcion
      and i.moneda = v_viejo.moneda
      and coalesce(i.monto_original, i.monto) = coalesce(v_viejo.monto_original, v_viejo.monto)
    order by i.created_at
    limit 1;
    exit when not found;
    continue when v_mes.estado = 'cerrado';

    -- Cada mes conserva su cotizacion; si recien pasa a dolares usa la nueva.
    v_cotizacion := case when p_moneda = 'USD' then coalesce(v_otro.cotizacion, p_cotizacion) end;
    update public.ingresos set
      descripcion = trim(p_descripcion),
      monto = case when p_moneda = 'USD' then round(p_monto_original * v_cotizacion, 2) else p_monto end,
      moneda = p_moneda,
      monto_original = p_monto_original,
      cotizacion = v_cotizacion,
      tipo_cotizacion = case when p_moneda = 'USD'
        then coalesce(v_otro.tipo_cotizacion, p_tipo_cotizacion) end,
      cuenta_id = p_cuenta_id
    where id = v_otro.id;
    v_cambiados := v_cambiados + 1;
  end loop;

  return v_cambiados;
end;
$$;

comment on function public.editar_ingreso_fijo(uuid, text, numeric, date, text, numeric, numeric, text, uuid) is
  'Cambia un ingreso fijo en su mes y en los siguientes ya armados que tenian el mismo monto. Devuelve cuantos meses siguientes cambio.';
revoke execute on function public.editar_ingreso_fijo(uuid, text, numeric, date, text, numeric, numeric, text, uuid)
  from public, anon;
grant execute on function public.editar_ingreso_fijo(uuid, text, numeric, date, text, numeric, numeric, text, uuid)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Salarios de meses anteriores, solo para la evolucion
-- -----------------------------------------------------------------------------
create table public.salarios_anteriores (
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  periodo    date not null check (extract(day from periodo) = 1),
  monto      numeric(14, 2) not null check (monto > 0),
  moneda     text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  created_at timestamptz not null default now(),
  primary key (usuario_id, periodo)
);

comment on table public.salarios_anteriores is
  'Salarios de meses que no estan en la app. Solo se usan en la evolucion del salario: no suman a la plata disponible. monto esta en su moneda.';

alter table public.salarios_anteriores enable row level security;
create policy "salarios_anteriores propios" on public.salarios_anteriores
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
revoke all on public.salarios_anteriores from anon;
grant select, insert, update, delete on public.salarios_anteriores to authenticated;
