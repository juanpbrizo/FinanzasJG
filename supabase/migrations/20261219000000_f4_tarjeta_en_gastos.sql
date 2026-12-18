-- F4: resumen de tarjeta a pagar.
-- Los gastos en un pago con tarjeta de credito pueden indicar con que tarjeta
-- se pagaron, para sumarlos al resumen de esa tarjeta junto con las cuotas y
-- las suscripciones.

alter table public.movimientos
  add column if not exists tarjeta_id uuid references public.tarjetas_credito(id) on delete set null;

comment on column public.movimientos.tarjeta_id is
  'Tarjeta con la que se pago un gasto en un pago (medio_pago = credito). Las cuotas y suscripciones toman la tarjeta de su compra o suscripcion.';

-- Solo tiene sentido en gastos con credito.
alter table public.movimientos drop constraint if exists movimientos_tarjeta_solo_credito;
alter table public.movimientos
  add constraint movimientos_tarjeta_solo_credito
  check (tarjeta_id is null or medio_pago = 'credito');

create index if not exists movimientos_tarjeta_idx
  on public.movimientos (tarjeta_id) where tarjeta_id is not null;

-- La tarjeta tiene que ser del mismo usuario que el gasto: RLS de movimientos
-- no mira la tabla de tarjetas, asi que se valida aca.
create or replace function public.validar_tarjeta_movimiento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.tarjeta_id is not null and not exists (
    select 1 from tarjetas_credito t
    where t.id = new.tarjeta_id and t.usuario_id = new.usuario_id
  ) then
    raise exception 'La tarjeta no existe o no es tuya' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.validar_tarjeta_movimiento() from public, anon;

drop trigger if exists tr_validar_tarjeta_movimiento on public.movimientos;
create trigger tr_validar_tarjeta_movimiento
before insert or update of tarjeta_id, usuario_id on public.movimientos
for each row execute function public.validar_tarjeta_movimiento();
