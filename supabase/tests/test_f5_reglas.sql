-- Pruebas de F5: reglas de categoria.

insert into auth.users values ('cccccccc-0000-4000-8000-000000000000'), ('dddddddd-0000-4000-8000-000000000000');

set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000000', false);
insert into fondos_plantilla (id, nombre, monto_sugerido)
  values ('fc000000-0000-4000-8000-000000000001', 'Movilidad', 1000);
insert into categorias_plantilla (id, fondo_plantilla_id, nombre, monto_sugerido)
  values ('cc000000-0000-4000-8000-000000000001', 'fc000000-0000-4000-8000-000000000001', 'Transporte', 1000);
insert into reglas_categoria (patron, categoria_plantilla_id)
  values ('Uber', 'cc000000-0000-4000-8000-000000000001');

do $$
begin
  begin
    insert into reglas_categoria (patron, categoria_plantilla_id)
      values ('  uber ', 'cc000000-0000-4000-8000-000000000001');
    raise exception 'FALLO: se duplico una regla';
  exception when unique_violation then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub', 'dddddddd-0000-4000-8000-000000000000', false);
do $$
begin
  if exists (select 1 from reglas_categoria) then
    raise exception 'FALLO: se ven reglas ajenas';
  end if;
  begin
    insert into reglas_categoria (patron, categoria_plantilla_id)
      values ('taxi', 'cc000000-0000-4000-8000-000000000001');
    raise exception 'FALLO: regla con categoria ajena';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;

delete from auth.users where id in ('cccccccc-0000-4000-8000-000000000000', 'dddddddd-0000-4000-8000-000000000000');
