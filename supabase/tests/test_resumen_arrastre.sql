-- Resumen del mes: lo que viene de los meses anteriores se calcula en vivo.

insert into auth.users values
  ('a7a7a7a7-0000-0000-0000-000000000001'),
  ('a7a7a7a7-0000-0000-0000-000000000002');

create or replace function pg_temp.resumen(p_periodo date, p_arrastre numeric, p_sin_asignar numeric, p_que text)
returns void language plpgsql as $$
declare r record;
begin
  select * into r from v_resumen_periodo where periodo = p_periodo;
  if r.saldo_arrastrado is distinct from p_arrastre
     or r.dinero_sin_asignar is distinct from p_sin_asignar then
    raise exception 'FALLO (%): arrastre % y sin asignar %, se esperaba % y %',
      p_que, r.saldo_arrastrado, r.dinero_sin_asignar, p_arrastre, p_sin_asignar;
  end if;
end
$$;

create or replace function pg_temp.gastar(p_periodo date, p_monto numeric)
returns void language sql as $$
  insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select cm.id, 'Gasto', p_monto, p_periodo + 9
  from categorias_mensuales cm
  join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join periodos_mes pm on pm.id = fm.periodo_id
  where pm.periodo = p_periodo and cm.nombre = 'Super';
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a7a7a7a7-0000-0000-0000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Hogar', 1000, 'gasto');
insert into categorias_plantilla (fondo_plantilla_id, nombre, monto_sugerido)
  select id, 'Super', 1000 from fondos_plantilla;

-- Noviembre todavia sin ingresos: no se arrastra presupuesto que no es plata.
select inicializar_periodo('2026-11-01');
select inicializar_periodo('2026-12-01');
select pg_temp.resumen('2026-11-01', 0, -1000, 'primer mes');
select pg_temp.resumen('2026-12-01', 0, -1000, 'mes anterior sin ingresos');

-- Los ingresos y gastos cargados despues de armar el mes tambien cuentan.
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  select id, 'Sueldo', 1500, false, periodo from periodos_mes;
select pg_temp.gastar('2026-11-01', 400);
select pg_temp.resumen('2026-12-01', 1100, 1600, 'arrastre en vivo');

-- El arrastre se acumula mes a mes.
select pg_temp.gastar('2026-12-01', 600);
select inicializar_periodo('2027-01-01');
select pg_temp.resumen('2027-01-01', 2000, 1000, 'arrastre acumulado');

-- Un mes que termina en rojo no deja deuda en el siguiente.
select pg_temp.gastar('2026-12-01', 5000);
select pg_temp.resumen('2027-01-01', 0, -1000, 'mes anterior en rojo');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  select id, 'Sueldo', 1500, false, periodo from periodos_mes where periodo = '2027-01-01';
select inicializar_periodo('2027-02-01');
select pg_temp.resumen('2027-02-01', 1500, 500, 'despues de un mes en rojo');

-- Un mes armado sin arrastrar saldo arranca de cero.
select inicializar_periodo('2027-03-01', false);
select pg_temp.resumen('2027-03-01', 0, -1000, 'mes sin arrastre');

-- Los saldos de un usuario no se mezclan con los de otro.
select set_config('request.jwt.claim.sub', 'a7a7a7a7-0000-0000-0000-000000000002', false);
select inicializar_periodo('2027-04-01');
select pg_temp.resumen('2027-04-01', 0, 0, 'otro usuario');

reset role;
