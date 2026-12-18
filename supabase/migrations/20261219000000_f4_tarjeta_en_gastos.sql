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

-- Marca de "pagado" de cada resumen: una fila por tarjeta y mes de pago.
create table if not exists public.resumenes_pagados (
  id           uuid primary key default gen_random_uuid(),
  usuario_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tarjeta_id   uuid not null references public.tarjetas_credito (id) on delete cascade,
  periodo_pago date not null check (extract(day from periodo_pago) = 1),
  pagado_en    timestamptz not null default now(),
  constraint resumenes_pagados_uq unique (tarjeta_id, periodo_pago)
);

comment on table public.resumenes_pagados is
  'Resumenes de tarjeta marcados como pagados (F4). periodo_pago es el mes del vencimiento.';

alter table public.resumenes_pagados enable row level security;

drop policy if exists "resumenes_pagados propios" on public.resumenes_pagados;
create policy "resumenes_pagados propios" on public.resumenes_pagados
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (
    usuario_id = (select auth.uid())
    and exists (
      select 1 from public.tarjetas_credito t
      where t.id = tarjeta_id and t.usuario_id = (select auth.uid())
    )
  );

grant select, insert, delete on public.resumenes_pagados to authenticated;
