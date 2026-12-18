-- F5: reglas para elegir la categoria de un gasto por su descripcion
-- ("uber" va a Transporte). Apuntan a la categoria de la PLANTILLA porque cada
-- mes tiene sus propias categorias; la app busca la del mes por plantilla_id.

create table if not exists public.reglas_categoria (
  id                     uuid primary key default gen_random_uuid(),
  usuario_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  patron                 text not null check (length(trim(patron)) >= 2),
  categoria_plantilla_id uuid not null references public.categorias_plantilla (id) on delete cascade,
  created_at             timestamptz not null default now()
);

create unique index if not exists reglas_categoria_usuario_patron_uq
  on public.reglas_categoria (usuario_id, lower(trim(patron)));

comment on table public.reglas_categoria is
  'F5: si la descripcion de un gasto contiene `patron` (sin importar mayusculas ni acentos), se propone esa categoria.';

alter table public.reglas_categoria enable row level security;
drop policy if exists "reglas_categoria propias" on public.reglas_categoria;
create policy "reglas_categoria propias" on public.reglas_categoria
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (
    usuario_id = (select auth.uid())
    and public.es_categoria_plantilla_propia(categoria_plantilla_id)
  );
grant select, insert, update, delete on public.reglas_categoria to authenticated;
