-- F2: cuentas y billeteras (efectivo, banco, Mercado Pago...) con saldo real.
-- Los gastos y los ingresos pueden indicar de que cuenta salio o a cual entro
-- la plata; con eso y las transferencias entre cuentas se calcula el saldo.
-- Los gastos con tarjeta de credito no tocan ninguna cuenta hasta que se paga
-- el resumen (eso se registra como un egreso de la cuenta).

create table if not exists public.cuentas (
  id                  uuid primary key default gen_random_uuid(),
  usuario_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre              text not null check (length(trim(nombre)) > 0),
  tipo                text not null default 'banco'
                        check (tipo in ('efectivo', 'banco', 'billetera', 'inversion')),
  moneda              text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  saldo_inicial       numeric(14, 2) not null default 0,
  fecha_saldo_inicial date not null default current_date,
  activa              boolean not null default true,
  created_at          timestamptz not null default now(),
  constraint cuentas_usuario_nombre_uq unique (usuario_id, nombre)
);

comment on table public.cuentas is
  'Donde esta la plata (F2). El saldo se calcula desde saldo_inicial a la fecha_saldo_inicial.';

alter table public.cuentas enable row level security;
drop policy if exists "cuentas propias" on public.cuentas;
create policy "cuentas propias" on public.cuentas
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
grant select, insert, update, delete on public.cuentas to authenticated;

-- Helper para RLS y triggers: la cuenta es del usuario actual.
create or replace function public.es_cuenta_propia(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cuentas c where c.id = p_id and c.usuario_id = (select auth.uid())
  );
$$;
revoke execute on function public.es_cuenta_propia(uuid) from public, anon;
grant execute on function public.es_cuenta_propia(uuid) to authenticated;

-- Transferencias entre cuentas y movimientos sueltos de una cuenta.
--   transferencia: sale `monto` de `desde` y entra `monto_destino` en `hacia`
--                  (distintos si se compran dolares).
--   egreso:        sale de `desde` (pago del resumen de la tarjeta, retiro...).
--   ingreso:       entra en `hacia` (algo que no es un ingreso del presupuesto).
--   ajuste:        conciliacion: corrige el saldo para que coincida con el real.
create table if not exists public.movimientos_cuenta (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo            text not null check (tipo in ('transferencia', 'egreso', 'ingreso', 'ajuste')),
  desde_cuenta_id uuid references public.cuentas (id) on delete cascade,
  hacia_cuenta_id uuid references public.cuentas (id) on delete cascade,
  monto           numeric(14, 2) not null check (monto > 0),
  monto_destino   numeric(14, 2) check (monto_destino > 0),
  fecha           date not null default current_date,
  descripcion     text,
  created_at      timestamptz not null default now(),
  constraint movimientos_cuenta_forma_chk check (
    (tipo = 'transferencia' and desde_cuenta_id is not null and hacia_cuenta_id is not null
       and desde_cuenta_id <> hacia_cuenta_id)
    or (tipo = 'egreso' and desde_cuenta_id is not null and hacia_cuenta_id is null)
    or (tipo = 'ingreso' and hacia_cuenta_id is not null and desde_cuenta_id is null)
    or (tipo = 'ajuste' and num_nonnulls(desde_cuenta_id, hacia_cuenta_id) = 1)
  )
);

create index if not exists movimientos_cuenta_desde_idx on public.movimientos_cuenta (desde_cuenta_id);
create index if not exists movimientos_cuenta_hacia_idx on public.movimientos_cuenta (hacia_cuenta_id);

alter table public.movimientos_cuenta enable row level security;
drop policy if exists "movimientos_cuenta propios" on public.movimientos_cuenta;
create policy "movimientos_cuenta propios" on public.movimientos_cuenta
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (
    usuario_id = (select auth.uid())
    and (desde_cuenta_id is null or public.es_cuenta_propia(desde_cuenta_id))
    and (hacia_cuenta_id is null or public.es_cuenta_propia(hacia_cuenta_id))
  );
grant select, insert, update, delete on public.movimientos_cuenta to authenticated;

-- Gastos e ingresos: de que cuenta.
alter table public.movimientos
  add column if not exists cuenta_id uuid references public.cuentas (id) on delete set null;
alter table public.ingresos
  add column if not exists cuenta_id uuid references public.cuentas (id) on delete set null;

create index if not exists movimientos_cuenta_idx on public.movimientos (cuenta_id) where cuenta_id is not null;
create index if not exists ingresos_cuenta_idx on public.ingresos (cuenta_id) where cuenta_id is not null;

-- La cuenta tiene que ser del usuario y de una moneda que cierre: una cuenta
-- en dolares solo acepta gastos en dolares, y los ingresos (en pesos) solo
-- van a cuentas en pesos.
create or replace function public.validar_cuenta_movimiento()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta record;
begin
  if new.cuenta_id is null then
    return new;
  end if;
  select c.usuario_id, c.moneda into v_cuenta from public.cuentas c where c.id = new.cuenta_id;
  if v_cuenta.usuario_id is distinct from new.usuario_id then
    raise exception 'La cuenta no existe o no es tuya' using errcode = '42501';
  end if;
  if v_cuenta.moneda = 'USD' and new.moneda <> 'USD' then
    raise exception 'Una cuenta en dólares solo acepta gastos en dólares' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.validar_cuenta_movimiento() from public, anon;

drop trigger if exists tr_validar_cuenta_movimiento on public.movimientos;
create trigger tr_validar_cuenta_movimiento
before insert or update of cuenta_id, usuario_id, moneda on public.movimientos
for each row execute function public.validar_cuenta_movimiento();

create or replace function public.validar_cuenta_ingreso()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid;
  v_cuenta record;
begin
  select pm.usuario_id into v_usuario from public.periodos_mes pm where pm.id = new.periodo_id;

  -- Los ingresos fijos que se copian al abrir un mes conservan la cuenta.
  if new.cuenta_id is null and new.es_fijo then
    select i.cuenta_id into new.cuenta_id
    from public.ingresos i
    join public.periodos_mes pm on pm.id = i.periodo_id
    where pm.usuario_id = v_usuario
      and i.es_fijo
      and i.descripcion = new.descripcion
      and i.cuenta_id is not null
      and i.periodo_id <> new.periodo_id
    order by pm.periodo desc
    limit 1;
  end if;

  if new.cuenta_id is null then
    return new;
  end if;
  select c.usuario_id, c.moneda into v_cuenta from public.cuentas c where c.id = new.cuenta_id;
  if v_cuenta.usuario_id is distinct from v_usuario then
    raise exception 'La cuenta no existe o no es tuya' using errcode = '42501';
  end if;
  if v_cuenta.moneda <> 'ARS' then
    raise exception 'Los ingresos van a una cuenta en pesos' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.validar_cuenta_ingreso() from public, anon;

drop trigger if exists tr_validar_cuenta_ingreso on public.ingresos;
create trigger tr_validar_cuenta_ingreso
before insert or update of cuenta_id, periodo_id on public.ingresos
for each row execute function public.validar_cuenta_ingreso();

-- Saldo de cada cuenta: inicial + ingresos - gastos + transferencias, desde la
-- fecha del saldo inicial. En una cuenta en dolares los gastos cuentan por su
-- monto original en dolares.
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
        select sum(i.monto) from public.ingresos i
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

comment on view public.v_saldos_cuentas is 'Saldo calculado de cada cuenta (F2).';
grant select on public.v_saldos_cuentas to authenticated;
