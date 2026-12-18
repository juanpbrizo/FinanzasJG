-- =============================================================================
-- app-finanzas :: Fase 4 — permisos de funciones
-- =============================================================================
-- Postgres da EXECUTE a PUBLIC en toda funcion nueva y Supabase ademas se lo da
-- al rol `anon`. Las RPC ya rechazan sin sesion (auth.uid() null), pero no hay
-- motivo para que el rol anonimo pueda llamarlas: se revoca en todas las
-- funciones del esquema public y se deja solo `authenticated`.
-- Tambien se cambian los privilegios por defecto para las funciones futuras.

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      -- Las funciones de extensiones (si las hubiera en public) quedan como estan.
      and not exists (
        select 1 from pg_depend d
        where d.objid = p.oid and d.deptype = 'e'
      )
  loop
    execute format('revoke execute on function %s from public, anon', f.firma);
    execute format('grant execute on function %s to authenticated', f.firma);
  end loop;
end
$$;

alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema public grant execute on functions to authenticated;
