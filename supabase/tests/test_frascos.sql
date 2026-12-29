-- Frascos: plata apartada, topes, aportes automaticos y conversion de fondos.

insert into auth.users values
  ('f1f1f1f1-0000-4000-8000-000000000001'),
  ('f1f1f1f1-0000-4000-8000-000000000002');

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
create function pg_temp.frasco(n text) returns uuid language sql as
  $$ select id from frascos where nombre = n and archivado_at is null $$;
create function pg_temp.saldo(n text) returns numeric language sql as
  $$ select saldo from v_frascos where nombre = n and archivado_at is null $$;
create function pg_temp.sin_asignar(p date) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = p $$;
create function pg_temp.presupuesto(p date, n text) returns numeric language sql as
  $$ select monto_presupuestado from fondos_mensuales where id = pg_temp.fondo(p, n) $$;
create function pg_temp.gastar(p date, n text, m numeric) returns void language sql as $$
  insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select id, 'g', m, p + 5 from categorias_mensuales where fondo_mensual_id = pg_temp.fondo(p, n)
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'f1f1f1f1-0000-4000-8000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Casa', 400, 'gasto');
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'Super' from fondos_plantilla;
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 1000, true, '2026-05-01');

-- 1. Guardar y sacar -----------------------------------------------------------
insert into frascos (nombre, tope) values ('Mudanza', 500);
insert into frascos (nombre, tope, saldo_inicial) values ('Celular', 1000, 300);
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 600, 'el saldo inicial no se descuenta');

select mover_plata_frasco(pg_temp.frasco('Mudanza'), pg_temp.mes('2026-05-01'), 250);
select mover_plata_frasco(pg_temp.frasco('Mudanza'), pg_temp.mes('2026-05-01'), 100,
  pg_temp.fondo('2026-05-01', 'Casa'));
select pg_temp.igual(pg_temp.saldo('Mudanza'), 350, 'saldo del frasco');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 350, 'solo lo que salio de sin asignar');
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Casa'), 300, 'el fondo cede lo suyo');

select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Mudanza'),
  pg_temp.mes('2026-05-01'), 151)$$, 'Te pasás del tope: a Mudanza le faltan $ 150,00.');
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Celular'),
  pg_temp.mes('2026-05-01'), 351)$$, 'No alcanza: sin asignar hay $ 350,00.');
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Celular'),
  pg_temp.mes('2026-05-01'), 301, pg_temp.fondo('2026-05-01', 'Casa'))$$, 'No alcanza: en Casa%');
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Mudanza'),
  pg_temp.mes('2026-05-01'), -351)$$, 'En Mudanza no hay tanta plata.');

-- Sacar devuelve la plata y no es un ingreso.
select mover_plata_frasco(pg_temp.frasco('Mudanza'), pg_temp.mes('2026-05-01'), -50, p_nota => 'Urgencia');
select mover_plata_frasco(pg_temp.frasco('Celular'), pg_temp.mes('2026-05-01'), -100);
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 500, 'sacar devuelve la plata');
select pg_temp.igual((select total_ingresos from v_resumen_periodo), 1000, 'sacar no es un ingreso');

-- 2. Deshacer -------------------------------------------------------------------
-- La extraccion de 50 deja 300: el pase de 100 desde Casa se puede borrar.
select borrar_movimiento_frasco((select id from plata_apartada where monto = 100));
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Casa'), 400, 'vuelve al fondo de origen');
select pg_temp.igual(pg_temp.saldo('Mudanza'), 200, 'saldo despues de borrar');
select pg_temp.debe_fallar($$select borrar_movimiento_frasco(
  (select id from plata_apartada where monto = 250))$$, 'Ya sacaste parte%');
select borrar_movimiento_frasco((select id from plata_apartada where monto = -50));
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 450, 'sin asignar despues de deshacer');

-- 3. Lo guardado no reaparece al mes siguiente; aportes automaticos -------------
update frascos set aporte_automatico = 300 where nombre = 'Mudanza';
insert into frascos (nombre, tope, aporte_automatico) values ('Viaje', 5000, 2000);
insert into frascos (nombre, moneda, tope, aporte_automatico) values ('Dolares', 'USD', 1000, 0.1);
select pg_temp.gastar('2026-05-01', 'Casa', 400);
select inicializar_periodo('2026-06-01');
-- Mayo: 1000 - 400 - 250 + 100 = 450. Junio: 450 + 1000 - 400 - 250 (hasta el tope).
select pg_temp.igual((select saldo_arrastrado from v_resumen_periodo where periodo = '2026-06-01'),
  450, 'lo apartado no se arrastra');
select pg_temp.igual(pg_temp.saldo('Mudanza'), 500, 'el aporte automatico llega justo al tope');
select pg_temp.igual(pg_temp.saldo('Viaje'), 0, 'si no alcanza no se hace');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 800, 'junio');
select pg_temp.igual((select count(*) from aportes_pendientes where motivo = 'sin_plata'
  and monto = 2000), 1, 'queda pendiente por falta de plata');
select pg_temp.igual((select count(*) from aportes_pendientes where motivo = 'sin_cotizacion'),
  1, 'queda pendiente por falta de cotizacion');
-- Volver a abrir el mes no repite aportes.
select inicializar_periodo('2026-06-01');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 800, 'armar dos veces');
-- Guardar a mano cierra el pendiente.
select mover_plata_frasco(pg_temp.frasco('Viaje'), pg_temp.mes('2026-06-01'), 10);
select pg_temp.igual((select count(*) from aportes_pendientes), 1, 'pendiente resuelto');
delete from aportes_pendientes;
select pg_temp.igual((select count(*) from aportes_pendientes), 0, 'pendiente descartado');

-- 4. Dolares ----------------------------------------------------------------------
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Dolares'),
  pg_temp.mes('2026-06-01'), 0.2)$$, 'Falta la cotización%');
select mover_plata_frasco(pg_temp.frasco('Dolares'), pg_temp.mes('2026-06-01'), 0.2,
  p_cotizacion => 1500, p_tipo_cotizacion => 'mep');
select pg_temp.igual(pg_temp.saldo('Dolares'), 0.2, 'saldo en dolares');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 490, 'descuenta en pesos');
insert into cotizaciones_usuario (tipo, valor) values ('mep', 1600), ('oficial', 1400);
select inicializar_periodo('2026-07-01');
select pg_temp.igual((select monto from plata_apartada where origen = 'automatico'
  and moneda = 'USD'), 160, 'aporte automatico con el dolar MEP del dia');

-- 5. Mes cerrado, permisos y borrado -------------------------------------------------
select cerrar_periodo('2026-06-01');
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Viaje'),
  pg_temp.mes('2026-06-01'), 10)$$, 'El mes está cerrado%');
select pg_temp.debe_fallar($$select borrar_movimiento_frasco((select id from plata_apartada
  where monto = 10))$$, 'El mes está cerrado%');
select pg_temp.debe_fallar($$update frascos set saldo_inicial = 9999$$, 'permission denied%');
select pg_temp.debe_fallar($$insert into plata_apartada (periodo_id, frasco_id, monto, fecha)
  values (pg_temp.mes('2026-07-01'), pg_temp.frasco('Viaje'), 1, '2026-07-01')$$, 'permission denied%');
select pg_temp.debe_fallar($$delete from plata_apartada$$, 'permission denied%');
select pg_temp.debe_fallar($$select fn_tomar_plata(null, null, 1)$$, 'permission denied%');
select pg_temp.debe_fallar($$select eliminar_frasco(pg_temp.frasco('Viaje'))$$, 'El frasco todavía tiene plata%');
select mover_plata_frasco(pg_temp.frasco('Viaje'), pg_temp.mes('2026-07-01'), -10);
select eliminar_frasco(pg_temp.frasco('Viaje'));
select pg_temp.igual((select count(*) from frascos where nombre = 'Viaje' and archivado_at is not null),
  1, 'se archiva para conservar los meses anteriores');
insert into frascos (nombre, tope) values ('Viaje', 1);
select eliminar_frasco(pg_temp.frasco('Viaje'));
select pg_temp.igual((select count(*) from frascos where nombre = 'Viaje'), 1, 'sin uso se borra');

-- Otro usuario no ve ni mueve nada.
create temp table ajeno as select pg_temp.frasco('Mudanza') as frasco, pg_temp.mes('2026-07-01') as mes,
  (select id from plata_apartada limit 1) as mov;
select set_config('request.jwt.claim.sub', 'f1f1f1f1-0000-4000-8000-000000000002', false);
select pg_temp.igual((select count(*) from v_frascos) + (select count(*) from plata_apartada), 0, 'ajenos');
select pg_temp.debe_fallar($$select mover_plata_frasco(frasco, mes, 1) from ajeno$$, 'El mes todavía%');
select pg_temp.debe_fallar($$select borrar_movimiento_frasco(mov) from ajeno$$, 'No se encontró%');
select pg_temp.debe_fallar($$select eliminar_frasco(frasco) from ajeno$$, 'No se encontró%');

-- 6. Conversion, con meses armados por la version anterior ---------------------------
-- Alli el primer fondo de ahorro/inversion recibia todo el sobrante del mes.
insert into fondos_plantilla (nombre, monto_sugerido, tipo, prioridad, meta_monto, meta_fecha, meta_inicial)
values ('Plazo fijo', 50, 'inversion', 1, null, null, 0),
       ('Mudanza', 100, 'ahorro', 2, 5000, '2027-06-01', 1000),
       ('Auto', 30, 'ahorro', 3, null, null, 0),
       ('Casa', 400, 'gasto', 4, null, null, 0);
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'c' || nombre from fondos_plantilla;
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 700, true, '2026-05-01');
select pg_temp.gastar('2026-05-01', 'Casa', 400);
select inicializar_periodo('2026-06-01');
-- Lo ahorrado en mayo (50 + 100 + 30) estaba todo en Plazo fijo.
update fondos_mensuales set monto_presupuestado = 230, ahorro_arrastrado = 180
  where id = pg_temp.fondo('2026-06-01', 'Plazo fijo');
update fondos_mensuales set monto_presupuestado = 100, ahorro_arrastrado = 0
  where id = pg_temp.fondo('2026-06-01', 'Mudanza');
update fondos_mensuales set monto_presupuestado = 30, ahorro_arrastrado = 0
  where id = pg_temp.fondo('2026-06-01', 'Auto');
select pg_temp.gastar('2026-06-01', 'Casa', 400);
select pg_temp.gastar('2026-06-01', 'Mudanza', 20);
select cerrar_periodo('2026-05-01');
create temp table mayo as
  select to_jsonb(f) as f from fondos_mensuales f where periodo_id = pg_temp.mes('2026-05-01');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 240, 'junio antes: 700 + 300 - 760');
select pg_temp.igual((select sum(saldo) from fondos_por_convertir()), 1180 + 60, 'saldos propuestos');

create function pg_temp.propuesta() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('plantilla_id', plantilla_id, 'saldo', saldo, 'tope', tope,
    'fecha', fecha, 'aporte', aporte)) from fondos_por_convertir() $$;

-- Simular devuelve los numeros y no cambia nada.
do $$
declare s jsonb; r jsonb;
begin
  s := convertir_fondos_ahorro(pg_temp.propuesta(), true);
  if (select count(*) from frascos) + (select count(*) from plata_apartada) <> 0
     or (select count(*) from fondos_plantilla where not activo) <> 0
     or pg_temp.sin_asignar('2026-06-01') <> 240 then
    raise exception 'FALLO: simular guardo algo';
  end if;
  r := convertir_fondos_ahorro(pg_temp.propuesta());
  if r <> s then raise exception 'FALLO: simulado % y real %', s, r; end if;
  perform pg_temp.igual((r ->> 'disponible_antes')::numeric, 1000, 'disponible antes');
  perform pg_temp.igual((r ->> 'disponible_despues')::numeric, 1000 - 180 - 60, 'disponible despues');
end $$;
select pg_temp.igual(pg_temp.saldo('Mudanza'), 1180, 'Mudanza con lo que ya tenia');
select pg_temp.igual(pg_temp.saldo('Auto'), 60, 'Auto');
select pg_temp.igual((select saldo_inicial from frascos where nombre = 'Mudanza'), 1000, 'saldo inicial');
select pg_temp.igual(pg_temp.presupuesto('2026-06-01', 'Plazo fijo'), 100, 'la inversion queda con lo suyo');
select pg_temp.igual((select acumulado from v_metas_ahorro where nombre = 'Plazo fijo'), 100, 'meta de la inversion');
-- El sobrante de Casa era 0: lo que no esta en fondos ni frascos no cambia.
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 240, 'sin asignar queda igual');
select pg_temp.igual(pg_temp.presupuesto('2026-06-01', 'Mudanza'), 20, 'el fondo queda vacio, con su gasto');
do $$ begin
  if exists (select f from mayo except select to_jsonb(f) from fondos_mensuales f) then
    raise exception 'FALLO: cambio un mes anterior';
  end if;
end $$;
select pg_temp.igual((select monto_ahorro_inversion from v_analytics_anual where periodo = '2026-06-01'),
  50 + 80 + 30, 'ahorro del mes en la evolucion anual');
select pg_temp.debe_fallar($$select borrar_movimiento_frasco((select id from plata_apartada
  where origen = 'conversion' limit 1))$$, 'Es lo que ya tenías%');
select pg_temp.debe_fallar($$select convertir_fondos_ahorro('[]')$$, 'No hay fondos%');

-- El mes siguiente sigue de largo: aportes solos y nada se duplica.
select inicializar_periodo('2026-07-01');
select pg_temp.igual(pg_temp.saldo('Mudanza'), 1280, 'aporte de julio');
select pg_temp.igual(pg_temp.presupuesto('2026-07-01', 'Plazo fijo'), 150, 'inversion en julio');
-- 1000 - 400 - 20 - 240 = 340 de arrastre; + 700 - 400 - 150 - 130.
select pg_temp.igual(pg_temp.sin_asignar('2026-07-01'), 360, 'julio');

-- 7. Conversion: saldo corregido, cobros en el fondo y ultimo mes cerrado -------------
insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Perro', 60, 'ahorro');
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'Vet' from fondos_plantilla where nombre = 'Perro';
select sincronizar_fondos_desde_plantilla('2026-07-01');
insert into tarjetas_credito (nombre, dia_cierre, dia_vencimiento) values ('Visa', 1, 10);
insert into suscripciones (nombre, monto, tarjeta_id, categoria_plantilla_id, dia_vencimiento)
  select 'Seguro', 1, (select id from tarjetas_credito), id, 1 from categorias_plantilla where nombre = 'Vet';
select pg_temp.debe_fallar($$select convertir_fondos_ahorro(pg_temp.propuesta())$$, 'Seguro se cobra de Perro%');
delete from suscripciones;
select pg_temp.debe_fallar($$select convertir_fondos_ahorro('[]')$$, 'Revisá el saldo%');
select cerrar_periodo('2026-07-01');
select pg_temp.debe_fallar($$select convertir_fondos_ahorro(pg_temp.propuesta())$$, 'Tu último mes está cerrado%');
select reabrir_periodo('2026-07-01');
-- Dice que en realidad tiene 45: los otros 15 quedan sin asignar.
select convertir_fondos_ahorro(jsonb_set(pg_temp.propuesta(), '{0,saldo}', '45'));
select pg_temp.igual(pg_temp.saldo('Perro'), 45, 'saldo corregido');
select pg_temp.igual(pg_temp.sin_asignar('2026-07-01'), 360 - 60 + 15, 'la diferencia queda sin asignar');

-- 8. Borrar la cuenta con frascos y meses cerrados ------------------------------------
select cerrar_periodo('2026-07-01');
select eliminar_mi_cuenta();
select set_config('request.jwt.claim.sub', 'f1f1f1f1-0000-4000-8000-000000000001', false);
select eliminar_mi_cuenta();
reset role;
select pg_temp.igual((select count(*) from frascos where usuario_id::text like 'f1f1f1f1%'), 0, 'cuenta borrada');
