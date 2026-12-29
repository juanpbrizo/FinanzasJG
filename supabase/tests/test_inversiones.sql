-- Inversiones: aportes, retiros, ajustes, aportes automaticos y conversion de fondos.

insert into auth.users values
  ('a7a7a7a7-0000-4000-8000-000000000001'),
  ('a7a7a7a7-0000-4000-8000-000000000002');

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
create function pg_temp.inv(n text) returns uuid language sql as
  $$ select id from inversiones where nombre = n and archivado_at is null $$;
create function pg_temp.capital(n text) returns numeric language sql as
  $$ select capital from v_inversiones where nombre = n and archivado_at is null $$;
create function pg_temp.hoy() returns date language sql as
  $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;
create function pg_temp.sin_asignar(p date) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = p $$;
create function pg_temp.presupuesto(p date, n text) returns numeric language sql as
  $$ select monto_presupuestado from fondos_mensuales where id = pg_temp.fondo(p, n) $$;
create function pg_temp.gastar(p date, n text, m numeric) returns void language sql as $$
  insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select id, 'g', m, p + 5 from categorias_mensuales where fondo_mensual_id = pg_temp.fondo(p, n)
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a7a7a7a7-0000-4000-8000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Casa', 400, 'gasto');
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'Super' from fondos_plantilla;
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 1000, true, '2026-05-01');

-- 1. Invertir y retirar ----------------------------------------------------------
insert into inversiones (nombre, tna_estimada, capital_inicial, fecha_inicio)
  values ('Plazo', 30, 2000, '2025-05-01');
select pg_temp.igual((select capitalizacion_meses from inversiones), 6, 'cada 6 meses por defecto');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 600, 'el capital inicial no se descuenta');
select mover_plata_inversion(pg_temp.inv('Plazo'), pg_temp.mes('2026-05-01'), 200, p_fecha => '2026-05-10');
select mover_plata_inversion(pg_temp.inv('Plazo'), pg_temp.mes('2026-05-01'), 100,
  pg_temp.fondo('2026-05-01', 'Casa'), p_fecha => '2026-05-11');
select pg_temp.igual(pg_temp.capital('Plazo'), 2300, 'capital con aportes');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 400, 'invertir descuenta');
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Casa'), 300, 'el fondo cede lo suyo');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Plazo'),
  pg_temp.mes('2026-05-01'), 401)$$, 'No alcanza: sin asignar hay%');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Plazo'),
  pg_temp.mes('2026-05-01'), -2301)$$, 'En Plazo no hay tanta plata.');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Plazo'),
  pg_temp.mes('2026-05-01'), 1, p_fecha => '2025-04-30')$$, 'La inversión empezó%');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Plazo'),
  pg_temp.mes('2026-05-01'), 1, p_fecha => pg_temp.hoy() + 5)$$, 'La fecha no puede ser futura.');

-- 2. Ajustes -----------------------------------------------------------------------
select ajustar_inversion(pg_temp.inv('Plazo'), 2500, '2026-05-15');
select pg_temp.igual(pg_temp.capital('Plazo'), 2500, 'el ajuste reemplaza el capital');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 400, 'ajustar no mueve plata del mes');
-- El mismo dia, cargado despues: se suma.
select mover_plata_inversion(pg_temp.inv('Plazo'), pg_temp.mes('2026-05-01'), 50, p_fecha => '2026-05-15');
select pg_temp.igual(pg_temp.capital('Plazo'), 2550, 'aporte posterior al ajuste');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Plazo'),
  pg_temp.mes('2026-05-01'), 1, p_fecha => '2026-05-14')$$, 'El 15/05/2026 ajustaste%');
select pg_temp.debe_fallar($$select ajustar_inversion(pg_temp.inv('Plazo'), 1, '2026-05-14')$$, 'Ya hay un ajuste%');
select pg_temp.debe_fallar($$select ajustar_inversion(pg_temp.inv('Plazo'), -1)$$, 'Escribí cuánto%');
-- Lo que ganó también se puede retirar.
select mover_plata_inversion(pg_temp.inv('Plazo'), pg_temp.mes('2026-05-01'), -2400, p_fecha => '2026-05-20');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 2750, 'retirar devuelve la plata');
select pg_temp.igual((select total_ingresos from v_resumen_periodo), 1000, 'retirar no es un ingreso');
select pg_temp.debe_fallar($$select borrar_ajuste_inversion((select id from ajustes_inversion))$$, 'Después de ese ajuste retiraste%');
select pg_temp.debe_fallar($$select borrar_movimiento_inversion((select id from plata_apartada where monto = 200))$$, 'Ajustaste el capital%');
select borrar_movimiento_inversion((select id from plata_apartada where monto = -2400));
select borrar_ajuste_inversion((select id from ajustes_inversion));
select pg_temp.igual(pg_temp.capital('Plazo'), 2350, 'capital sin el ajuste');
select borrar_movimiento_inversion((select id from plata_apartada where monto = 100));
select pg_temp.igual(pg_temp.presupuesto('2026-05-01', 'Casa'), 400, 'vuelve al fondo de origen');
select pg_temp.igual(pg_temp.sin_asignar('2026-05-01'), 350, 'despues de deshacer');

-- 3. Aportes automaticos: despues de los frascos ----------------------------------------
insert into frascos (nombre, tope, aporte_automatico) values ('Mudanza', 5000, 500);
update inversiones set aporte_automatico = 400;
insert into inversiones (nombre, tna_estimada, aporte_automatico) values ('Grande', 10, 9000);
insert into inversiones (nombre, moneda, tna_estimada, aporte_automatico) values ('Dolar', 'USD', 8, 0.1);
select pg_temp.gastar('2026-05-01', 'Casa', 400);
select inicializar_periodo('2026-06-01');
-- Arrastre 350 + 1000 - 400 (Casa) - 500 (frasco) - 400 (Plazo) = 50.
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 50, 'junio');
select pg_temp.igual(pg_temp.capital('Plazo'), 2650, 'aporte automatico');
select pg_temp.igual((select count(*) from plata_apartada where origen = 'automatico'
  and inversion_id is not null and fecha = pg_temp.hoy()), 1, 'con la fecha real');
select pg_temp.igual((select count(*) from aportes_pendientes_inversion where motivo = 'sin_plata'
  and monto = 9000), 1, 'pendiente por falta de plata');
select pg_temp.igual((select count(*) from aportes_pendientes_inversion where motivo = 'sin_cotizacion'),
  1, 'pendiente por falta de cotizacion');
select inicializar_periodo('2026-06-01');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 50, 'armar dos veces no repite');
select mover_plata_inversion(pg_temp.inv('Grande'), pg_temp.mes('2026-06-01'), 10);
select pg_temp.igual((select count(*) from aportes_pendientes_inversion), 1, 'pendiente resuelto');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Dolar'),
  pg_temp.mes('2026-06-01'), 0.01)$$, 'Falta la cotización%');
select mover_plata_inversion(pg_temp.inv('Dolar'), pg_temp.mes('2026-06-01'), 0.02,
  p_cotizacion => 1500, p_tipo_cotizacion => 'mep');
select pg_temp.igual(pg_temp.capital('Dolar'), 0.02, 'capital en dolares');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 10, 'descuenta en pesos');
select pg_temp.igual((select monto_ahorro_inversion from v_analytics_anual where periodo = '2026-06-01'),
  500 + 400 + 10 + 30, 'cuenta en la evolucion anual');

-- 4. Permisos, mes cerrado y borrado ------------------------------------------------------
select pg_temp.debe_fallar($$update inversiones set capital_inicial = 9$$, 'permission denied%');
select pg_temp.debe_fallar($$insert into ajustes_inversion (inversion_id, capital, fecha)
  values (pg_temp.inv('Plazo'), 1, '2026-06-01')$$, 'permission denied%');
select pg_temp.debe_fallar($$delete from inversiones$$, 'permission denied%');
select pg_temp.debe_fallar($$select fn_aportes_automaticos(null)$$, 'permission denied%');
select pg_temp.debe_fallar($$select eliminar_inversion(pg_temp.inv('Grande'))$$, 'La inversión todavía%');
select ajustar_inversion(pg_temp.inv('Grande'), 0);
select eliminar_inversion(pg_temp.inv('Grande'));
select pg_temp.igual((select count(*) from inversiones where nombre = 'Grande' and archivado_at is not null),
  1, 'se archiva');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), 10, 'perder una inversion no devuelve plata');
insert into inversiones (nombre, tna_estimada, capital_inicial) values ('Grande', 1, 5);
select eliminar_inversion(pg_temp.inv('Grande'));
select pg_temp.igual((select count(*) from inversiones where nombre = 'Grande'), 1, 'sin uso se borra');
select cerrar_periodo('2026-06-01');
select pg_temp.debe_fallar($$select mover_plata_inversion(pg_temp.inv('Plazo'),
  pg_temp.mes('2026-06-01'), 1)$$, 'El mes está cerrado%');

create temp table ajeno as select pg_temp.inv('Plazo') as inv, pg_temp.mes('2026-06-01') as mes,
  (select id from plata_apartada where inversion_id is not null limit 1) as mov,
  (select id from ajustes_inversion limit 1) as aj;
select set_config('request.jwt.claim.sub', 'a7a7a7a7-0000-4000-8000-000000000002', false);
select pg_temp.igual((select count(*) from v_inversiones) + (select count(*) from ajustes_inversion)
  + (select count(*) from aportes_pendientes_inversion), 0, 'ajenos');
select pg_temp.debe_fallar($$select mover_plata_inversion(inv, mes, 1) from ajeno$$, 'El mes todavía%');
select pg_temp.debe_fallar($$select borrar_movimiento_inversion(mov) from ajeno$$, 'No se encontró%');
select pg_temp.debe_fallar($$select ajustar_inversion(inv, 1) from ajeno$$, 'No se encontró%');
select pg_temp.debe_fallar($$select borrar_ajuste_inversion(aj) from ajeno$$, 'No se encontró%');
select pg_temp.debe_fallar($$select eliminar_inversion(inv) from ajeno$$, 'No se encontró%');

-- 5. Conversion ---------------------------------------------------------------------------
insert into fondos_plantilla (nombre, monto_sugerido, tipo, prioridad, meta_inicial)
values ('Acciones', 50, 'inversion', 1, 0), ('Fci', 100, 'inversion', 2, 1000),
       ('Ahorro', 30, 'ahorro', 3, 0), ('Casa', 400, 'gasto', 4, 0);
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'c' || nombre from fondos_plantilla;
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 700, true, '2026-05-01');
select pg_temp.gastar('2026-05-01', 'Casa', 400);
select inicializar_periodo('2026-06-01');
select pg_temp.gastar('2026-06-01', 'Fci', 20);
create temp table mayo as
  select to_jsonb(f) as f from fondos_mensuales f where periodo_id = pg_temp.mes('2026-05-01');

create function pg_temp.propuesta() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('plantilla_id', plantilla_id, 'saldo', saldo, 'tna', 25,
    'capitalizacion', 1, 'aporte', aporte)) from fondos_inversion_por_convertir() $$;
select pg_temp.debe_fallar($$select convertir_fondos_inversion(pg_temp.propuesta())$$, 'Primero pasá%');
select convertir_fondos_ahorro((select jsonb_agg(jsonb_build_object('plantilla_id', plantilla_id,
  'saldo', saldo)) from fondos_por_convertir()));
select pg_temp.igual((select sum(saldo) from fondos_inversion_por_convertir()), 100 + 1180, 'saldos propuestos');
select pg_temp.debe_fallar($$select convertir_fondos_inversion('[]')$$, 'Revisá el saldo%');

create temp table antes as select disponible, sin from (
  select total_ingresos + saldo_arrastrado - total_apartado as disponible, dinero_sin_asignar as sin
  from v_resumen_periodo where periodo = '2026-06-01') x;
do $$
declare s jsonb; r jsonb;
begin
  s := convertir_fondos_inversion(pg_temp.propuesta(), true);
  if (select count(*) from inversiones) <> 0
     or (select count(*) from plata_apartada where inversion_id is not null) <> 0
     or (select count(*) from fondos_plantilla where not activo) <> 1 then
    raise exception 'FALLO: simular guardo algo';
  end if;
  r := convertir_fondos_inversion(pg_temp.propuesta());
  if r <> s then raise exception 'FALLO: simulado % y real %', s, r; end if;
end $$;
select pg_temp.igual(pg_temp.capital('Acciones'), 100, 'Acciones');
select pg_temp.igual(pg_temp.capital('Fci'), 1180, 'Fci');
select pg_temp.igual((select capital_inicial from inversiones where nombre = 'Fci'), 1000, 'lo previo a la app');
select pg_temp.igual((select total_ingresos + saldo_arrastrado - total_apartado from v_resumen_periodo
  where periodo = '2026-06-01'), (select disponible - 280 from antes), 'baja lo invertido');
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), (select sin from antes), 'sin asignar no cambia');
select pg_temp.igual(pg_temp.presupuesto('2026-06-01', 'Fci'), 20, 'el fondo queda con su gasto');
do $$ begin
  if exists (select f from mayo except select to_jsonb(f) from fondos_mensuales f) then
    raise exception 'FALLO: cambio un mes anterior';
  end if;
end $$;
select pg_temp.debe_fallar($$select borrar_movimiento_inversion((select id from plata_apartada
  where origen = 'conversion' and inversion_id is not null limit 1))$$, 'Es lo que ya tenías%');
select inicializar_periodo('2026-07-01');
select pg_temp.igual(pg_temp.capital('Fci'), 1280, 'aporte de julio');
select pg_temp.igual((select count(*) from fondos_mensuales where periodo_id = pg_temp.mes('2026-07-01')),
  1, 'julio ya no tiene fondos de inversion');

-- 6. Borrar la cuenta ------------------------------------------------------------------------
select eliminar_mi_cuenta();
select set_config('request.jwt.claim.sub', 'a7a7a7a7-0000-4000-8000-000000000001', false);
select eliminar_mi_cuenta();
reset role;
select pg_temp.igual((select count(*) from inversiones where usuario_id::text like 'a7a7a7a7%'), 0, 'cuenta borrada');
