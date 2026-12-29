-- Las seis partes a la vez: frascos, deudas, servicios, inversiones, ingresos en
-- dolares y modo sin fondos comparten la misma plata sin contarla dos veces.

insert into auth.users values
  ('6a6a6a6a-0000-4000-8000-000000000001'),
  ('6a6a6a6a-0000-4000-8000-000000000002');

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
create function pg_temp.este() returns date language sql as $$ select mes_actual() $$;
create function pg_temp.proximo() returns date language sql as
  $$ select (mes_actual() + interval '1 month')::date $$;
create function pg_temp.mes(p date) returns uuid language sql as
  $$ select id from periodos_mes where periodo = p $$;
create function pg_temp.fondo(p date, n text) returns uuid language sql as
  $$ select id from fondos_mensuales where periodo_id = pg_temp.mes(p) and nombre = n $$;
create function pg_temp.sin_asignar(p date) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = p $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '6a6a6a6a-0000-4000-8000-000000000001', false);

-- 1. Un mes con todo -------------------------------------------------------------
insert into cotizaciones_usuario (tipo, valor, actualizado_en) values ('mep', 100, now());
insert into fondos_plantilla (nombre, monto_sugerido, tipo)
  values ('Casa', 300, 'gasto'), ('Préstamo', 100, 'deuda');
insert into categorias_plantilla (fondo_plantilla_id, nombre)
  select id, 'Super' from fondos_plantilla where nombre = 'Casa';
select inicializar_periodo(pg_temp.este());
insert into ingresos (periodo_id, descripcion, monto, moneda, monto_original, cotizacion,
                      tipo_cotizacion, es_fijo, fecha)
  values (pg_temp.mes(pg_temp.este()), 'Sueldo', 1000, 'USD', 10, 100, 'mep', true, pg_temp.este());
select crear_servicio('Alquiler', 200, 'ARS', pg_temp.este(), 1, 'transferencia');
select cambiar_monto_servicio(id, 250, 'ARS', pg_temp.proximo()) from servicios_fijos;
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.este()), 400, 'sueldo menos fondos y alquiler');

insert into frascos (nombre, aporte_automatico) values ('Viaje', 50);
insert into inversiones (nombre, moneda, tna_estimada, aporte_automatico) values ('Bono', 'USD', 8, 1);
insert into deudas (nombre, monto_inicial, fondo_plantilla_id)
  select 'Banco', 500, id from fondos_plantilla where nombre = 'Préstamo';
select mover_plata_frasco(id, pg_temp.mes(pg_temp.este()), 100) from frascos;
select mover_plata_inversion(id, pg_temp.mes(pg_temp.este()), 1, null, 100, 'mep') from inversiones;
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.este()), 200, 'menos frasco e inversion');
select pagar_deuda(id, pg_temp.mes(pg_temp.este()), 100, pg_temp.fondo(pg_temp.este(), 'Préstamo')) from deudas;
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.este()), 200, 'pagar desde el fondo no toca lo sin asignar');
select pagar_deuda(id, pg_temp.mes(pg_temp.este()), 50) from deudas;
insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select id, 'Compra', 100, pg_temp.este() from categorias_mensuales where nombre = 'Super';
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.este()), 150, 'sin asignar con todo');
select pg_temp.igual((select saldo from v_deudas), 350, 'la deuda baja con los dos pagos');
select pg_temp.igual((select monto_ahorro_inversion from v_analytics_anual), 200,
  'pagar deudas no es ahorrar');

-- 2. Mes siguiente ---------------------------------------------------------------
update cotizaciones_usuario set valor = 110;
select inicializar_periodo(pg_temp.proximo());
select pg_temp.igual((select monto from ingresos where periodo_id = pg_temp.mes(pg_temp.proximo())),
  1100, 'el sueldo en dolares usa la cotizacion nueva');
select pg_temp.igual((select saldo_arrastrado from v_resumen_periodo where periodo = pg_temp.proximo()),
  350, 'arrastre: 1000 - 300 gastados - 350 apartados');
select pg_temp.igual((select presupuesto from (select monto_presupuestado as presupuesto
  from fondos_mensuales where periodo_id = pg_temp.mes(pg_temp.proximo()) and de_servicios) x),
  250, 'alquiler con el monto nuevo');
-- 1100 + 350 - fondos (300 + 100 + 250) - frasco 50 - inversion 110
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.proximo()), 640, 'sin asignar del mes siguiente');
select pg_temp.igual((select saldo from v_frascos), 150, 'aporte automatico al frasco');
select pg_temp.igual((select capital from v_inversiones), 2, 'aporte automatico a la inversion');
-- Volver a sincronizar no repite nada.
select inicializar_periodo(pg_temp.proximo());
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.proximo()), 640, 'sincronizar no repite');

-- 3. Sin fondos: todas las partes toman de la misma plata libre --------------------
insert into preferencias_usuario (usa_fondos) values (false);
create function pg_temp.libre() returns numeric language sql as
  $$ select libre from v_plata_sin_fondos where periodo_id = pg_temp.mes(pg_temp.proximo()) $$;
-- 1100 + 350 - 160 apartados - 250 de alquiler
select pg_temp.igual(pg_temp.libre(), 1040, 'plata libre');
select pagar_deuda(id, pg_temp.mes(pg_temp.proximo()), 340) from deudas;
select mover_plata_inversion(id, pg_temp.mes(pg_temp.proximo()), 2, null, 110, 'mep') from inversiones;
select mover_plata_frasco(id, pg_temp.mes(pg_temp.proximo()), 80) from frascos;
select pg_temp.igual(pg_temp.libre(), 400, 'deuda, inversion y frasco bajan la plata libre');
select pg_temp.debe_fallar($$select mover_plata_frasco((select id from frascos),
  pg_temp.mes(pg_temp.proximo()), 401)$$, 'No alcanza%400,00.');

-- 4. Cada cosa se deshace con su funcion y devuelve lo suyo ------------------------
select pg_temp.debe_fallar($$select borrar_movimiento_frasco(id) from plata_apartada
  where deuda_id is not null$$, 'No se encontró el movimiento.');
select pg_temp.debe_fallar($$select borrar_movimiento_frasco(id) from plata_apartada
  where inversion_id is not null$$, 'No se encontró el movimiento.');
select borrar_pago_deuda(id) from plata_apartada
  where deuda_id is not null and periodo_id = pg_temp.mes(pg_temp.proximo());
select borrar_movimiento_inversion(id) from plata_apartada
  where inversion_id is not null and periodo_id = pg_temp.mes(pg_temp.proximo()) and origen = 'manual';
select borrar_movimiento_frasco(id) from plata_apartada
  where frasco_id is not null and periodo_id = pg_temp.mes(pg_temp.proximo()) and origen = 'manual';
select pg_temp.igual(pg_temp.libre(), 1040, 'deshacer devuelve todo');
select pg_temp.igual((select saldo from v_deudas), 350, 'la deuda vuelve a subir');
update preferencias_usuario set usa_fondos = true;
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.proximo()), 640, 'volver a los fondos');

-- 5. Un movimiento va a un solo lugar ----------------------------------------------
reset role;
select pg_temp.debe_fallar($$update plata_apartada set deuda_id = (select id from deudas
  where nombre = 'Banco') where inversion_id is not null$$, '%plata_apartada_un_destino_chk%');
select pg_temp.debe_fallar($$update plata_apartada set frasco_id = null where frasco_id is not null$$,
  '%plata_apartada_un_destino_chk%');
set role authenticated;

-- 6. Deshacer un pase cuyo fondo ya es un frasco: la plata queda sin asignar --------
select set_config('request.jwt.claim.sub', '6a6a6a6a-0000-4000-8000-000000000002', false);
insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Colchón', 100, 'ahorro');
select inicializar_periodo(pg_temp.este());
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes(pg_temp.este()), 'Sueldo', 500, true, pg_temp.este());
insert into frascos (nombre) values ('Bici');
select mover_plata_frasco((select id from frascos), pg_temp.mes(pg_temp.este()), 30,
  pg_temp.fondo(pg_temp.este(), 'Colchón'));
select convertir_fondos_ahorro(jsonb_agg(jsonb_build_object('plantilla_id', plantilla_id, 'saldo', 70)))
  from fondos_por_convertir();
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.este()), 400, 'convertido: 500 - 70 - 30');
select borrar_movimiento_frasco(pa.id) from plata_apartada pa
  join frascos f on f.id = pa.frasco_id where f.nombre = 'Bici';
select pg_temp.igual(pg_temp.sin_asignar(pg_temp.este()), 430, 'vuelve a lo sin asignar');
select pg_temp.igual((select monto_presupuestado from fondos_mensuales where convertido), 0,
  'el fondo convertido no recibe plata');

-- 7. Borrar la cuenta se lleva todo lo de las secciones nuevas -----------------------
select set_config('request.jwt.claim.sub', '6a6a6a6a-0000-4000-8000-000000000001', false);
select eliminar_mi_cuenta();
reset role;
select pg_temp.igual((select count(*) from plata_apartada
  where usuario_id = '6a6a6a6a-0000-4000-8000-000000000001'), 0, 'sin movimientos');
select pg_temp.igual((select count(*) from servicios_fijos
  where usuario_id = '6a6a6a6a-0000-4000-8000-000000000001'), 0, 'sin servicios');
select pg_temp.igual((select count(*) from auth.users
  where id = '6a6a6a6a-0000-4000-8000-000000000001'), 0, 'sin usuario');
