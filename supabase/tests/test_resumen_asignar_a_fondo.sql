-- Pasar plata de "sin asignar" a un fondo.

insert into auth.users values
  ('b8b8b8b8-0000-0000-0000-000000000001'),
  ('b8b8b8b8-0000-0000-0000-000000000002');

create or replace function pg_temp.estado(p_super numeric, p_sin_asignar numeric, p_que text)
returns void language plpgsql as $$
declare
  v_super numeric;
  v_sin numeric;
begin
  select fm.monto_presupuestado, r.dinero_sin_asignar into v_super, v_sin
  from fondos_mensuales fm join v_resumen_periodo r on r.periodo_id = fm.periodo_id
  where fm.nombre = 'Hogar';
  if v_super is distinct from p_super or v_sin is distinct from p_sin_asignar then
    raise exception 'FALLO (%): fondo % y sin asignar %, se esperaba % y %',
      p_que, v_super, v_sin, p_super, p_sin_asignar;
  end if;
end
$$;

create or replace function pg_temp.falla(p_sql text, p_error text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_error then return; end if;
    raise exception 'FALLO: se esperaba "%" y dio "%"', p_error, sqlerrm;
  end;
  raise exception 'FALLO: debia fallar con "%"', p_error;
end
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'b8b8b8b8-0000-0000-0000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Hogar', 1000, 'gasto');
select inicializar_periodo('2026-11-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  select id, 'Sueldo', 1500, false, periodo from periodos_mes;
select pg_temp.estado(1000, 500, 'antes');

create temp table ids as
  select fm.periodo_id, fm.id as fondo_id from fondos_mensuales fm;

select asignar_a_fondo(periodo_id, fondo_id, 200.50) from ids;
select pg_temp.estado(1200.50, 299.50, 'despues de asignar');

do $$
begin
  if (select count(*) from transferencias_fondos where fondo_origen_id is null and monto = 200.50) <> 1 then
    raise exception 'FALLO: la asignacion no quedo en el historial';
  end if;
end
$$;

-- No se puede asignar mas de lo que hay, ni montos invalidos.
select pg_temp.falla('select asignar_a_fondo(periodo_id, fondo_id, 299.51) from ids', '%quedan 299.50');
select pg_temp.falla('select asignar_a_fondo(periodo_id, fondo_id, 0) from ids', '%positivo%');
select pg_temp.falla('select asignar_a_fondo(periodo_id, fondo_id, null) from ids', '%positivo%');
select pg_temp.falla('select asignar_a_fondo(periodo_id, gen_random_uuid(), 1) from ids', '%destino%');

-- Se puede usar todo lo que queda.
select asignar_a_fondo(periodo_id, fondo_id, 299.50) from ids;
select pg_temp.estado(1500, 0, 'todo asignado');

-- Otro usuario no puede tocar el mes ajeno.
select set_config('request.jwt.claim.sub', 'b8b8b8b8-0000-0000-0000-000000000002', false);
select pg_temp.falla('select asignar_a_fondo(periodo_id, fondo_id, 1) from ids', '%sin permiso%');

-- En un mes cerrado no se mueve nada.
select set_config('request.jwt.claim.sub', 'b8b8b8b8-0000-0000-0000-000000000001', false);
select cerrar_periodo('2026-11-01');
select pg_temp.falla('select asignar_a_fondo(periodo_id, fondo_id, 1) from ids', '%cerrado%');

reset role;
drop table ids;
