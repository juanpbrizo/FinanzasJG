-- Ingresos en dolares, aumentos y salarios anteriores.
insert into auth.users values
  ('e4e4e4e4-0000-4000-8000-000000000001'), ('e4e4e4e4-0000-4000-8000-000000000002');

create function pg_temp.igual(p_real anyelement, p_esperado anyelement, p_que text) returns void
language plpgsql as $$
begin
  if p_real is distinct from p_esperado then
    raise exception 'FALLO: % = %, se esperaba %', p_que, p_real, p_esperado;
  end if;
end $$;
create function pg_temp.mes(p date) returns uuid language sql as
  $$ select id from periodos_mes where periodo = p $$;
create function pg_temp.sueldo(p date) returns ingresos language sql as
  $$ select * from ingresos where periodo_id = pg_temp.mes(p) and es_fijo limit 1 $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'e4e4e4e4-0000-4000-8000-000000000001', false);
insert into fondos_plantilla (nombre, monto_sugerido) values ('General', 100);
insert into cotizaciones_usuario (tipo, valor) values ('mep', 1000);
insert into cuentas (id, nombre, moneda, fecha_saldo_inicial) values
  ('e4000000-0000-4000-8000-000000000001', 'Caja USD', 'USD', '2026-01-01'),
  ('e4000000-0000-4000-8000-000000000002', 'Banco', 'ARS', '2026-01-01');

-- Salario en dolares a una cuenta en dolares.
select inicializar_periodo('2026-01-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha, moneda, monto_original, cotizacion, tipo_cotizacion, cuenta_id)
  values (pg_temp.mes('2026-01-01'), 'Sueldo', 1000000, true, '2026-01-31', 'USD', 1000, 1000, 'mep',
          'e4000000-0000-4000-8000-000000000001');
select pg_temp.igual((select saldo from v_saldos_cuentas where nombre = 'Caja USD'), 1000.00, 'saldo en dolares');
select pg_temp.igual((select total_ingresos from v_resumen_periodo where periodo = '2026-01-01'), 1000000.00, 'ingresos en pesos');

-- Al armar el mes siguiente se copia en dolares y con la cotizacion nueva.
update cotizaciones_usuario set valor = 1200 where tipo = 'mep';
select inicializar_periodo('2026-02-01');
select pg_temp.igual((pg_temp.sueldo('2026-02-01')).moneda, 'USD', 'moneda copiada');
select pg_temp.igual((pg_temp.sueldo('2026-02-01')).monto, 1200000.00, 'pesos con la cotizacion nueva');
select pg_temp.igual((pg_temp.sueldo('2026-02-01')).fecha, '2026-02-28'::date, 'fecha');
select pg_temp.igual((select saldo from v_saldos_cuentas where nombre = 'Caja USD'), 2000.00, 'saldo con el segundo sueldo');

-- Un ingreso fijo en pesos cargado a mano con el mismo nombre queda en pesos.
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-02-01'), 'Sueldo', 1000000, true, '2026-02-10');
select pg_temp.igual((select count(*) from ingresos where moneda = 'ARS' and cuenta_id is null), 1::bigint, 'a mano en pesos');
delete from ingresos where moneda = 'ARS';

-- Aumento en enero: tambien cambia febrero, con la cotizacion de febrero.
select pg_temp.igual(editar_ingreso_fijo((pg_temp.sueldo('2026-01-01')).id, 'Sueldo', 1100000, '2026-01-31',
  'USD', 1100, 1000, 'mep', 'e4000000-0000-4000-8000-000000000001'), 1, 'meses cambiados');
select pg_temp.igual((pg_temp.sueldo('2026-02-01')).monto, 1320000.00, 'febrero con el aumento');

-- Pasar a pesos y de cuenta; se frena en un mes con otro monto y saltea los cerrados.
select inicializar_periodo('2026-03-01');
select inicializar_periodo('2026-04-01');
update ingresos set monto = 1440000, monto_original = 1200 where periodo_id = pg_temp.mes('2026-04-01');
select cerrar_periodo('2026-02-01');
select pg_temp.igual(editar_ingreso_fijo((pg_temp.sueldo('2026-01-01')).id, 'Sueldo', 900000, '2026-01-31',
  p_cuenta_id => 'e4000000-0000-4000-8000-000000000002'), 1, 'solo marzo');
select pg_temp.igual((pg_temp.sueldo('2026-02-01')).monto, 1320000.00, 'febrero cerrado');
select pg_temp.igual((pg_temp.sueldo('2026-03-01')).monto, 900000.00, 'marzo');
select pg_temp.igual((pg_temp.sueldo('2026-03-01')).moneda, 'ARS', 'marzo en pesos');
select pg_temp.igual((pg_temp.sueldo('2026-04-01')).monto_original, 1200.00, 'abril tenia otro monto');

-- Dolares sin cotizacion: no entra.
do $$ begin
  insert into ingresos (periodo_id, descripcion, monto, moneda, monto_original)
    values (pg_temp.mes('2026-04-01'), 'Mal', 10, 'USD', 10);
  raise exception 'FALLO: ingreso en dolares sin cotizacion';
exception when check_violation then null; end $$;

-- Los salarios anteriores no tocan el mes.
create temp table antes as select periodo, dinero_sin_asignar from v_resumen_periodo;
insert into salarios_anteriores (periodo, monto) values ('2025-12-01', 800000), ('2026-04-01', 5);
select pg_temp.igual((select count(*) from antes a join v_resumen_periodo r using (periodo)
  where a.dinero_sin_asignar is distinct from r.dinero_sin_asignar), 0::bigint, 'meses movidos por el historial');

-- Otra persona no ve ni cambia nada.
create temp table ajeno as select (pg_temp.sueldo('2026-04-01')).id;
select set_config('request.jwt.claim.sub', 'e4e4e4e4-0000-4000-8000-000000000002', false);
select pg_temp.igual((select count(*) from salarios_anteriores), 0::bigint, 'salarios ajenos');
do $$ begin
  perform editar_ingreso_fijo((select id from ajeno), 'X', 1, '2026-04-01');
  raise exception 'FALLO: edito un ingreso ajeno';
exception when raise_exception then
  if sqlerrm like 'FALLO%' then raise; end if;
end $$;
reset role;
delete from auth.users where id::text like 'e4e4e4e4%';
