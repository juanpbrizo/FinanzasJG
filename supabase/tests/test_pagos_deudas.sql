-- Deudas: pagos, correcciones, dolares, cuentas y permisos.

insert into auth.users values
  ('d1d1d1d1-0000-4000-8000-000000000001'),
  ('d1d1d1d1-0000-4000-8000-000000000002');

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
create function pg_temp.fondo(p date, n text) returns uuid language sql as
  $$ select id from fondos_mensuales where periodo_id = pg_temp.mes(p) and nombre = n $$;
create function pg_temp.sin_asignar(p date) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = p $$;
create function pg_temp.presupuesto(p date, n text) returns numeric language sql as
  $$ select monto_presupuestado from fondos_mensuales where id = pg_temp.fondo(p, n) $$;
create function pg_temp.deuda(n text) returns uuid language sql as
  $$ select id from deudas where nombre = n $$;
create function pg_temp.saldo(n text) returns numeric language sql as
  $$ select saldo from v_deudas where nombre = n $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'd1d1d1d1-0000-4000-8000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values
  ('Casa', 400, 'gasto'), ('Prestamo', 100, 'deuda');
insert into cuentas (nombre, moneda, saldo_inicial, fecha_saldo_inicial) values
  ('Banco', 'ARS', 5000, '2026-01-01'), ('Dolares', 'USD', 500, '2026-01-01');
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 1500, true, '2026-05-01');

-- 1. Pagar ----------------------------------------------------------------------
insert into deudas (nombre, monto_inicial, fondo_plantilla_id)
  select 'Prestamo', 1000, id from fondos_plantilla where nombre = 'Prestamo';
insert into deudas (nombre, moneda, monto_inicial) values ('Primo', 'USD', 100);
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 1000, 'cargar una deuda no mueve plata');

select pagar_deuda(pg_temp.deuda('Prestamo'), pg_temp.mes('2026-05-01'), 100,
  pg_temp.fondo('2026-05-01', 'Prestamo'));
select pagar_deuda(pg_temp.deuda('Prestamo'), pg_temp.mes('2026-05-01'), 300);
select pg_temp.igual(pg_temp.saldo('Prestamo'), 600, 'cada pago baja la deuda');
select pg_temp.igual((select pagado from v_deudas where nombre = 'Prestamo'), 400, 'pagado');
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Prestamo'), 0, 'el fondo cede lo suyo');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 700, 'sale de sin asignar');
select pg_temp.igual((select total_gastado from v_resumen_periodo), 0, 'no es un gasto de un fondo');
select pg_temp.igual((select monto_ahorro_inversion from v_analytics_anual), 0, 'pagar no es ahorrar');

select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Prestamo'),
  pg_temp.mes('2026-05-01'), 600.01)$$, 'Es más de lo que debés: de Prestamo faltan $ 600,00.');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Prestamo'),
  pg_temp.mes('2026-05-01'), 1, pg_temp.fondo('2026-05-01', 'Prestamo'))$$, 'No alcanza: en Prestamo%');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Prestamo'),
  pg_temp.mes('2026-05-01'), -10)$$, 'El monto debe ser mayor a 0.');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Prestamo'),
  pg_temp.mes('2026-05-01'), null)$$, 'El monto debe ser mayor a 0.');

-- 2. Dolares y cuentas ----------------------------------------------------------
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Primo'),
  pg_temp.mes('2026-05-01'), 10)$$, 'Falta la cotización%');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Primo'),
  pg_temp.mes('2026-05-01'), 71, p_cotizacion => 10)$$, 'No alcanza: sin asignar hay $ 700,00.');
select pagar_deuda(pg_temp.deuda('Primo'), pg_temp.mes('2026-05-01'), 20,
  p_cotizacion => 10, p_tipo_cotizacion => 'mep',
  p_cuenta_id => (select id from cuentas where nombre = 'Dolares'), p_nota => 'Primera cuota');
select pagar_deuda(pg_temp.deuda('Primo'), pg_temp.mes('2026-05-01'), 5,
  p_cotizacion => 12, p_cuenta_id => (select id from cuentas where nombre = 'Banco'));
select pg_temp.igual(pg_temp.saldo('Primo'), 75, 'saldo en dolares');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 440, 'se descuentan los pesos');
select pg_temp.igual((select saldo from v_saldos_cuentas where nombre = 'Dolares'), 480,
  'la cuenta en dolares baja en dolares');
select pg_temp.igual((select saldo from v_saldos_cuentas where nombre = 'Banco'), 4940,
  'la cuenta en pesos baja en pesos');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Prestamo'),
  pg_temp.mes('2026-05-01'), 1, p_cuenta_id => (select id from cuentas where nombre = 'Dolares'))$$,
  '%cuenta en pesos.');

-- 3. Borrar un pago ---------------------------------------------------------------
select borrar_pago_deuda((select id from plata_apartada where nota = 'Primera cuota'));
select pg_temp.igual(pg_temp.saldo('Primo'), 95, 'la deuda vuelve a subir');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 640, 'la plata vuelve');
select pg_temp.igual((select saldo from v_saldos_cuentas where nombre = 'Dolares'), 500,
  'y vuelve a la cuenta');
select borrar_pago_deuda((select id from plata_apartada where fondo_origen_id is not null));
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Prestamo'), 100, 'vuelve al fondo');
select pg_temp.igual(pg_temp.saldo('Prestamo'), 700, 'saldo despues de borrar');

-- 4. Corregir el saldo --------------------------------------------------------------
select corregir_deuda(pg_temp.deuda('Prestamo'), 750.5, 'Intereses');
select pg_temp.igual(pg_temp.saldo('Prestamo'), 750.5, 'intereses');
select pg_temp.igual((select monto from correcciones_deuda), 50.5, 'queda la diferencia');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 640, 'corregir no mueve plata');
select pg_temp.debe_fallar($$select corregir_deuda(pg_temp.deuda('Prestamo'), 750.5)$$, 'Ese ya es%');
select pg_temp.debe_fallar($$select corregir_deuda(pg_temp.deuda('Prestamo'), -1)$$, 'Revisá%');
select corregir_deuda(pg_temp.deuda('Prestamo'), 700);

-- 5. Lo pagado no reaparece al mes siguiente ------------------------------------------
select inicializar_periodo('2026-06-01');
select pg_temp.igual((select saldo_arrastrado from v_resumen_periodo where periodo = '2026-06-01'),
  1140, '1500 - 300 - 60');
select cerrar_periodo('2026-05-01');
select pg_temp.debe_fallar($$select borrar_pago_deuda((select id from plata_apartada where monto = 300))$$,
  '%cerrado%');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Primo'), pg_temp.mes('2026-05-01'), 1,
  p_cotizacion => 10)$$, '%cerrado%');

-- 6. Vinculo con el fondo y eliminar -----------------------------------------------------
select pg_temp.debe_fallar($$insert into deudas (nombre, monto_inicial, fondo_plantilla_id)
  select 'Otra', 5, id from fondos_plantilla where nombre = 'Prestamo'$$, '%deudas_fondo_uq%');
select pg_temp.debe_fallar($$insert into deudas (nombre, monto_inicial) values (' prestamo ', 5)$$,
  '%deudas_usuario_nombre_uq%');
update fondos_plantilla set tipo = 'gasto' where nombre = 'Prestamo';
select pg_temp.igual((select count(fondo_plantilla_id) from v_deudas), 0, 'fondo que dejo de ser deuda');
delete from fondos_plantilla where nombre = 'Prestamo';
select pg_temp.igual(pg_temp.saldo('Prestamo'), 700, 'borrar el fondo no borra la deuda');

insert into deudas (nombre, monto_inicial) values ('Error', 5);
select eliminar_deuda(pg_temp.deuda('Error'));
select pg_temp.igual((select count(*) from deudas where nombre = 'Error'), 0, 'sin pagos se borra');
select eliminar_deuda(pg_temp.deuda('Prestamo'));
select pg_temp.igual((select count(*) from deudas where archivado_at is not null), 1, 'con pagos se archiva');
select pg_temp.igual((select total_apartado from v_resumen_periodo where periodo = '2026-05-01'),
  360, 'el mes no cambia');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Prestamo'),
  pg_temp.mes('2026-06-01'), 1)$$, 'No se encontró la deuda.');

-- 7. Permisos -------------------------------------------------------------------------------
select pg_temp.debe_fallar($$update deudas set monto_inicial = 1$$, 'permission denied%');
select pg_temp.debe_fallar($$insert into correcciones_deuda (deuda_id, monto, fecha)
  values (pg_temp.deuda('Primo'), 1, '2026-06-01')$$, 'permission denied%');
create temp table ajenos as select pg_temp.deuda('Primo') as deuda, pg_temp.mes('2026-06-01') as mes,
  (select id from plata_apartada where monto = 60) as pago,
  (select id from fondos_plantilla where nombre = 'Casa') as fondo,
  (select id from cuentas where nombre = 'Banco') as cuenta;
select set_config('request.jwt.claim.sub', 'd1d1d1d1-0000-4000-8000-000000000002', false);
select pg_temp.igual((select count(*) from v_deudas), 0, 'no se ven deudas ajenas');
select pg_temp.igual((select count(*) from correcciones_deuda), 0, 'ni sus correcciones');
select pg_temp.debe_fallar('select borrar_pago_deuda(pago) from ajenos', 'No se encontró el pago.');
select pg_temp.debe_fallar('select corregir_deuda(deuda, 1) from ajenos', 'No se encontró la deuda.');
select pg_temp.debe_fallar('select eliminar_deuda(deuda) from ajenos', 'No se encontró la deuda.');
select pg_temp.debe_fallar('select pagar_deuda(deuda, mes, 1) from ajenos', '%no está armado%');
select pg_temp.debe_fallar($$insert into deudas (nombre, monto_inicial, fondo_plantilla_id)
  select 'X', 1, fondo from ajenos$$, '%row-level security%');
select inicializar_periodo('2026-06-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-06-01'), 'Sueldo', 100, true, '2026-06-01');
insert into deudas (nombre, monto_inicial) values ('Mia', 50);
select pg_temp.debe_fallar($$select pagar_deuda(deuda, pg_temp.mes('2026-06-01'), 1, p_cotizacion => 1)
  from ajenos$$, 'No se encontró la deuda.');
select pg_temp.debe_fallar($$select pagar_deuda(pg_temp.deuda('Mia'), pg_temp.mes('2026-06-01'), 1,
  p_cuenta_id => cuenta) from ajenos$$, 'No se encontró la cuenta.');

reset role;
drop table ajenos;
delete from auth.users where id::text like 'd1d1d1d1-%';
