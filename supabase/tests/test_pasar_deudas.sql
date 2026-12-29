-- Pasar los fondos de deuda a la seccion Deudas: la plata sin gastar queda sin
-- asignar, los gastos y los meses anteriores no cambian y nada se pierde.

insert into auth.users values
  ('7b7b7b7b-0000-4000-8000-000000000001'),
  ('7b7b7b7b-0000-4000-8000-000000000002');

create function pg_temp.igual(p_real numeric, p_esperado numeric, p_que text) returns void
language plpgsql as $$
begin
  if p_real is distinct from p_esperado then
    raise exception 'FALLO: % = %, se esperaba %', p_que, p_real, p_esperado;
  end if;
end $$;
create function pg_temp.debe_fallar(p_sql text, p_mensaje text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like p_mensaje then
      raise exception 'FALLO: "%" dio "%", se esperaba "%"', p_sql, sqlerrm, p_mensaje;
    end if;
    return;
  end;
  raise exception 'FALLO: debio fallar: %', p_sql;
end $$;
create function pg_temp.mes(p date) returns uuid language sql as
  $$ select id from periodos_mes where periodo = p $$;
create function pg_temp.sin_asignar(p date) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = p $$;
create function pg_temp.pf(n text) returns uuid language sql as
  $$ select id from fondos_plantilla where nombre = n $$;
create function pg_temp.presupuesto(p date, n text) returns numeric language sql as
  $$ select monto_presupuestado from fondos_mensuales where periodo_id = pg_temp.mes(p) and nombre = n $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '7b7b7b7b-0000-4000-8000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values
  ('Casa', 400, 'gasto'), ('Banco', 100, 'deuda'), ('Primo', 50, 'deuda'), ('Auto', 30, 'deuda');
insert into categorias_plantilla (fondo_plantilla_id, nombre)
  values (pg_temp.pf('Banco'), 'Cuota'), (pg_temp.pf('Casa'), 'Super');
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 1000, true, '2026-05-01');
insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select id, 'Cuota', 100, '2026-05-10' from categorias_mensuales where nombre = 'Cuota';
select inicializar_periodo('2026-06-01');
insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select cm.id, 'Cuota', 40, '2026-06-10' from categorias_mensuales cm
  join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  where cm.nombre = 'Cuota' and fm.periodo_id = pg_temp.mes('2026-06-01');

-- 1000 + 900 de arrastre - 580 en fondos.
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 1320, 'antes');
select pg_temp.igual((select sin_gastar from fondos_deuda_por_convertir() where nombre = 'Banco'),
  60, 'lo que tiene sin gastar');

create function pg_temp.pedido() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('nombre', 'Lo que debo', 'moneda', 'ARS', 'monto', 5000,
      'fondos', jsonb_build_array(pg_temp.pf('Banco'), pg_temp.pf('Primo'))),
    jsonb_build_object('nombre', 'Auto', 'monto', 0, 'fondos', jsonb_build_array(pg_temp.pf('Auto'))))
$$;

-- Validaciones.
select pg_temp.debe_fallar($$select convertir_fondos_deuda('[]')$$, 'Revisá cuánto debés%');
select pg_temp.debe_fallar($$select convertir_fondos_deuda(pg_temp.pedido() || pg_temp.pedido())$$,
  'Revisá cuánto debés%');
select pg_temp.debe_fallar($$select convertir_fondos_deuda(
  jsonb_set(pg_temp.pedido(), '{0,monto}', 'null'))$$, 'Revisá cuánto debés%');
select pg_temp.debe_fallar($$select convertir_fondos_deuda(
  jsonb_set(pg_temp.pedido(), '{1,fondos}', jsonb_build_array(pg_temp.pf('Casa'))))$$,
  'Revisá cuánto debés%');
select pg_temp.debe_fallar($$select convertir_fondos_deuda(
  jsonb_set(pg_temp.pedido(), '{0,nombre}', '" "'))$$, 'Falta el nombre%');
insert into tarjetas_credito (nombre, dia_cierre, dia_vencimiento) values ('Visa', 20, 5);
insert into suscripciones (nombre, monto, tarjeta_id, dia_vencimiento, categoria_plantilla_id)
  select 'Seguro', 10, t.id, 5, c.id from tarjetas_credito t, categorias_plantilla c where c.nombre = 'Cuota';
select pg_temp.debe_fallar($$select convertir_fondos_deuda(pg_temp.pedido())$$,
  'Seguro se cobra de Banco%');
update suscripciones set activa = false;

-- Simular no guarda nada.
select pg_temp.igual((convertir_fondos_deuda(pg_temp.pedido(), true) ->> 'sin_asignar_despues')::numeric,
  1460, 'simulado: + 60 + 50 + 30');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 1320, 'simular no cambia');
select pg_temp.igual((select count(*) from deudas), 0, 'simular no crea');

select convertir_fondos_deuda(pg_temp.pedido());
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 1460, 'lo no gastado queda sin asignar');
select pg_temp.igual((select count(*) from v_deudas where nombre = 'Lo que debo' and saldo = 5000), 1,
  'una deuda que une dos fondos');
select pg_temp.igual((select count(*) from deudas), 1, 'con monto 0 no se crea');
select pg_temp.igual(pg_temp.presupuesto('2026-06-01', 'Banco'), 40, 'queda lo gastado');
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Banco'), 100, 'el mes anterior no cambia');
select pg_temp.igual((select sum(monto) from movimientos), 140, 'los gastos siguen');
select pg_temp.igual((select count(*) from fondos_deuda_por_convertir()), 0, 'no queda ninguno');
select pg_temp.debe_fallar($$select convertir_fondos_deuda('[]')$$, 'No hay fondos%');

-- El mes siguiente ya no los arma y no aparece plata de mas.
select inicializar_periodo('2026-07-01');
select pg_temp.igual((select count(*) from fondos_mensuales
  where periodo_id = pg_temp.mes('2026-07-01')), 1, 'solo Casa');
select pg_temp.igual(pg_temp.sin_asignar('2026-07-01'), 2460, '1000 + 1860 - 400');

-- Un fondo nuevo con el nombre de una deuda que ya existe, y el mes cerrado.
insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Lo que debo', 10, 'deuda');
select pg_temp.debe_fallar($$select convertir_fondos_deuda(jsonb_build_array(jsonb_build_object(
  'nombre', 'lo que debo', 'monto', 1, 'fondos', jsonb_build_array(pg_temp.pf('Lo que debo')))))$$,
  'Ya tenés una deuda%');
-- Otra persona no puede tocarlo.
create temporary table ajeno as select pg_temp.pf('Lo que debo') as id;
select set_config('request.jwt.claim.sub', '7b7b7b7b-0000-4000-8000-000000000002', false);
insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Mio', 10, 'deuda');
select pg_temp.debe_fallar($$select convertir_fondos_deuda(jsonb_build_array(jsonb_build_object(
  'nombre', 'x', 'monto', 1, 'fondos', jsonb_build_array(pg_temp.pf('Mio'), (select id from ajeno)))))$$,
  'Revisá cuánto debés%');
-- Sin ningun mes armado tambien se puede.
select convertir_fondos_deuda(jsonb_build_array(jsonb_build_object(
  'nombre', 'Mio', 'moneda', 'USD', 'monto', 20, 'fondos', jsonb_build_array(pg_temp.pf('Mio')))));
select pg_temp.igual((select saldo from v_deudas where moneda = 'USD'), 20, 'en dolares');
reset role;
