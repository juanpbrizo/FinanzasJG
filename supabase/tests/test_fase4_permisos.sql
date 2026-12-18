-- Pruebas de la Fase 4: el rol anonimo no puede ejecutar funciones de public.


do $$
declare
  v_firma text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v_firma
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and has_function_privilege('anon', p.oid, 'execute');

  if v_firma is not null then
    raise exception 'FALLO: anon puede ejecutar: %', v_firma;
  end if;

  if not has_function_privilege('authenticated', 'public.inicializar_periodo(date, boolean)', 'execute') then
    raise exception 'FALLO: authenticated perdio permiso sobre inicializar_periodo';
  end if;
end
$$;

-- La app sigue funcionando como usuario autenticado.
insert into auth.users values ('55555555-5555-5555-5555-555555555555');
set role authenticated;
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
insert into fondos_plantilla (nombre, monto_sugerido) values ('General', 100);
select inicializar_periodo('2026-06-01');
reset role;
