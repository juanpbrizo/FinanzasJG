-- Servicios fijos: cobro al armar el mes, historial de montos y fondo automatico.
-- Las fechas son relativas al mes actual: los cambios de monto no van al pasado.

insert into auth.users values
  ('5e5e5e5e-0000-4000-8000-000000000001'),
  ('5e5e5e5e-0000-4000-8000-000000000002');

create function pg_temp.igual(p_real anyelement, p_esperado anyelement, p_que text) returns void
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
-- m(0) es el mes actual, m(1) el que viene.
create function pg_temp.m(n integer) returns date language sql as
  $$ select (mes_actual() + make_interval(months => n))::date $$;
create function pg_temp.mes(n integer) returns uuid language sql as
  $$ select id from periodos_mes where periodo = pg_temp.m(n) $$;
create function pg_temp.sin_asignar(n integer) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = pg_temp.m(n) $$;
create function pg_temp.servicio(p text) returns uuid language sql as
  $$ select id from servicios_fijos where nombre = p and archivado_at is null $$;
create function pg_temp.cobro(n integer, p text) returns numeric language sql as $$
  select m.monto from movimientos m join servicios_fijos s on s.id = m.servicio_id
  where s.nombre = p and m.periodo_servicio = pg_temp.m(n) $$;
create function pg_temp.fondo_auto(n integer) returns numeric language sql as
  $$ select monto_presupuestado from fondos_mensuales
     where periodo_id = pg_temp.mes(n) and de_servicios $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '5e5e5e5e-0000-4000-8000-000000000001', false);

insert into fondos_plantilla (id, nombre, monto_sugerido)
  values ('5e000000-0000-4000-8000-00000000000a', 'Casa', 500);
insert into categorias_plantilla (id, fondo_plantilla_id, nombre)
  values ('5e000000-0000-4000-8000-00000000000b', '5e000000-0000-4000-8000-00000000000a', 'Expensas');
insert into cuentas (id, nombre, tipo, moneda) values
  ('5e000000-0000-4000-8000-00000000000c', 'Banco', 'banco', 'ARS'),
  ('5e000000-0000-4000-8000-00000000000d', 'Dolares', 'efectivo', 'USD');

select inicializar_periodo(pg_temp.m(-1));
select inicializar_periodo(pg_temp.m(0));
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes(0), 'Sueldo', 2000, true, pg_temp.m(0));

-- 1. Sin categoria: se descuenta en el momento y baja lo sin asignar ----------
select crear_servicio('Alquiler', 800, 'ARS', pg_temp.m(0), 31, 'transferencia',
  '5e000000-0000-4000-8000-00000000000c');
select pg_temp.igual(pg_temp.sin_asignar(0), 700::numeric, 'sin asignar con alquiler');
select pg_temp.igual(pg_temp.fondo_auto(0), 800::numeric, 'fondo automatico');
select pg_temp.igual((select count(*) from movimientos), 1::bigint, 'el mes anterior no se cobra');
select pg_temp.igual((select fecha_transaccion from movimientos),
  (pg_temp.m(1) - 1), 'dia 31 cae el ultimo del mes');
select pg_temp.igual((select saldo from v_saldos_cuentas where nombre = 'Banco'),
  -800::numeric, 'sale de la cuenta');

-- 2. Con categoria: va al fondo elegido y no cambia lo sin asignar ------------
select crear_servicio('Expensas', 100, 'ARS', pg_temp.m(0), 10, 'debito', null,
  '5e000000-0000-4000-8000-00000000000b');
select pg_temp.igual(pg_temp.sin_asignar(0), 700::numeric, 'sin asignar con expensas');
select pg_temp.igual(pg_temp.fondo_auto(0), 800::numeric, 'expensas no va al automatico');

-- 3. No se repite --------------------------------------------------------------
select inicializar_periodo(pg_temp.m(0));
select sincronizar_fondos_desde_plantilla(pg_temp.m(0));
select pg_temp.igual((select count(*) from movimientos), 2::bigint, 'cobros sin repetir');

-- 4. Cambio de monto desde el mes que viene -----------------------------------
select cambiar_monto_servicio(pg_temp.servicio('Alquiler'), 900, 'ARS', pg_temp.m(1));
select pg_temp.igual(pg_temp.cobro(0, 'Alquiler'), 800::numeric, 'este mes no cambia');
select inicializar_periodo(pg_temp.m(1));
select pg_temp.igual(pg_temp.cobro(1, 'Alquiler'), 900::numeric, 'el mes que viene si');
select pg_temp.igual(pg_temp.sin_asignar(1), (2000 + 1100 - 500 - 900)::numeric, 'sin asignar m1');

-- 5. Cambio desde este mes: actualiza el cobro hecho, y respeta el programado -
select cambiar_monto_servicio(pg_temp.servicio('Alquiler'), 850, 'ARS', pg_temp.m(0));
select pg_temp.igual(pg_temp.cobro(0, 'Alquiler'), 850::numeric, 'este mes actualizado');
select pg_temp.igual(pg_temp.cobro(1, 'Alquiler'), 900::numeric, 'el programado sigue');
select pg_temp.igual(pg_temp.fondo_auto(0), 850::numeric, 'el fondo sigue al cobro');
select cancelar_cambio_servicio(pg_temp.servicio('Alquiler'), pg_temp.m(1));
select pg_temp.igual(pg_temp.cobro(1, 'Alquiler'), 850::numeric, 'cambio cancelado');
select pg_temp.debe_fallar(format('select cancelar_cambio_servicio(%L, %L)',
  pg_temp.servicio('Alquiler'), pg_temp.m(0)), 'Solo se puede cancelar%');
select pg_temp.debe_fallar(format('select cambiar_monto_servicio(%L, 1, ''ARS'', %L)',
  pg_temp.servicio('Alquiler'), pg_temp.m(-1)), 'Los meses anteriores%');

-- 6. Corregir solo un mes: un cambio posterior no lo pisa ---------------------
update movimientos set monto = 870
  where servicio_id = pg_temp.servicio('Alquiler') and periodo_servicio = pg_temp.m(0);
select pg_temp.igual(pg_temp.fondo_auto(0), 870::numeric, 'fondo con el cobro corregido');
select cambiar_monto_servicio(pg_temp.servicio('Alquiler'), 1000, 'ARS', pg_temp.m(0));
select pg_temp.igual(pg_temp.cobro(0, 'Alquiler'), 870::numeric, 'corregido a mano');
select pg_temp.igual(pg_temp.cobro(1, 'Alquiler'), 1000::numeric, 'el otro mes se actualiza');

-- 7. Borrar el cobro o moverlo de fondo devuelve la plata ---------------------
update movimientos set categoria_mensual_id = (
    select cm.id from categorias_mensuales cm join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    where fm.periodo_id = pg_temp.mes(1) and cm.nombre = 'Expensas')
  where servicio_id = pg_temp.servicio('Alquiler') and periodo_servicio = pg_temp.m(1);
select pg_temp.igual(pg_temp.fondo_auto(1), 0::numeric, 'fondo al mover el cobro');
delete from movimientos
  where servicio_id = pg_temp.servicio('Alquiler') and periodo_servicio = pg_temp.m(0);
select pg_temp.igual(pg_temp.fondo_auto(0), 0::numeric, 'fondo al borrar el cobro');
select pg_temp.igual(pg_temp.sin_asignar(0), 1500::numeric, 'sin asignar al borrar');

-- 8. Dolares --------------------------------------------------------------------
select crear_servicio('Cochera', 50, 'USD', pg_temp.m(0), 5, 'efectivo');
select pg_temp.igual(pg_temp.cobro(0, 'Cochera'), null::numeric, 'sin cotizacion no se cobra');
insert into cotizaciones_usuario (tipo, valor) values ('oficial', 2), ('tarjeta', 9);
select sincronizar_fondos_desde_plantilla(pg_temp.m(0));
select pg_temp.igual(pg_temp.cobro(0, 'Cochera'), 100::numeric, 'con cotizacion oficial');
-- Una cuenta en dolares no frena el armado del mes de un servicio en pesos.
select crear_servicio('Luz', 30, 'ARS', pg_temp.m(0), 5, 'debito',
  '5e000000-0000-4000-8000-00000000000d');
select pg_temp.igual((select cuenta_id from movimientos where descripcion = 'Luz'
  and periodo_servicio = pg_temp.m(0)), null::uuid, 'luz sin cuenta en dolares');

-- 9. Pausar, y mes cerrado ------------------------------------------------------
update servicios_fijos set activo = false where nombre = 'Luz';
select cerrar_periodo(pg_temp.m(0));
select inicializar_periodo(pg_temp.m(2));
select pg_temp.igual(pg_temp.cobro(2, 'Luz'), null::numeric, 'pausado no se cobra');
select cambiar_monto_servicio(pg_temp.servicio('Expensas'), 120, 'ARS', pg_temp.m(0));
select pg_temp.igual(pg_temp.cobro(0, 'Expensas'), 100::numeric, 'el mes cerrado no cambia');
select pg_temp.igual(pg_temp.cobro(1, 'Expensas'), 120::numeric, 'el abierto si');

-- 10. Eliminar conserva los cobros, incluso de meses cerrados -----------------
select eliminar_servicio(pg_temp.servicio('Expensas'));
select pg_temp.igual(pg_temp.cobro(0, 'Expensas'), 100::numeric, 'cobro conservado');
select crear_servicio('Expensas', 90, 'ARS', pg_temp.m(3), 1, 'debito');
select eliminar_servicio(pg_temp.servicio('Expensas'));
select pg_temp.igual((select count(*) from servicios_fijos where nombre = 'Expensas'),
  1::bigint, 'sin cobros se borra del todo');

-- 11. Un fondo propio que se llama igual --------------------------------------
insert into fondos_plantilla (nombre, monto_sugerido) values ('Servicios fijos', 10);
select inicializar_periodo(pg_temp.m(3));
select pg_temp.igual((select nombre from fondos_mensuales
  where periodo_id = pg_temp.mes(3) and de_servicios), 'Servicios fijos (automático)', 'nombre libre');

-- 12. Otra persona ---------------------------------------------------------------
create temporary table ids as select pg_temp.servicio('Alquiler') as alquiler;
select set_config('request.jwt.claim.sub', '5e5e5e5e-0000-4000-8000-000000000002', false);
select pg_temp.igual((select count(*) from servicios_fijos), 0::bigint, 'RLS servicios');
select pg_temp.igual((select count(*) from servicios_montos), 0::bigint, 'RLS montos');
select pg_temp.debe_fallar(format('select cambiar_monto_servicio(%L, 1, ''ARS'', %L)',
  (select alquiler from ids), pg_temp.m(0)), 'No se encontró%');
select pg_temp.debe_fallar(format('select eliminar_servicio(%L)', (select alquiler from ids)),
  'No se encontró%');
select pg_temp.debe_fallar(format(
  'select crear_servicio(''x'', 1, ''ARS'', %L, 1, ''debito'', ''5e000000-0000-4000-8000-00000000000c'')',
  pg_temp.m(0)), 'La cuenta no existe%');
select pg_temp.debe_fallar(format(
  'select crear_servicio(''x'', 1, ''ARS'', %L, 1, ''debito'', null, ''5e000000-0000-4000-8000-00000000000b'')',
  pg_temp.m(0)), 'La categoría no existe%');

-- 13. Borrar la cuenta borra todo, con meses cerrados y servicios cobrados ----
select set_config('request.jwt.claim.sub', '5e5e5e5e-0000-4000-8000-000000000001', false);
select eliminar_mi_cuenta();
reset role;
select pg_temp.igual((select count(*) from servicios_fijos), 0::bigint, 'cuenta borrada');
