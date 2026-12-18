-- Pruebas de F1: gastos y suscripciones en dolares.

insert into auth.users values ('88888888-8888-8888-8888-888888888888');

set role authenticated;
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', false);
insert into fondos_plantilla (id, nombre, monto_sugerido)
  values ('b8888888-8888-4888-8888-888888888888', 'Servicios', 100000);
insert into categorias_plantilla (id, fondo_plantilla_id, nombre, monto_sugerido)
  values ('c8888888-8888-4888-8888-888888888888', 'b8888888-8888-4888-8888-888888888888', 'Streaming', 50000);
insert into tarjetas_credito (id, nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('a8888888-8888-4888-8888-888888888888', 'Visa', 1000000, 25, 5);
insert into suscripciones (nombre, monto, moneda, tarjeta_id, categoria_plantilla_id, dia_vencimiento)
  values ('Netflix', 10, 'USD', 'a8888888-8888-4888-8888-888888888888', 'c8888888-8888-4888-8888-888888888888', 10),
         ('Diario', 5000, 'ARS', 'a8888888-8888-4888-8888-888888888888', 'c8888888-8888-4888-8888-888888888888', 10);

do $$
declare
  v_n integer;
  v_mov record;
  v_cat uuid;
begin
  -- Sin cotizacion: la suscripcion en dolares no se cobra en pesos por error.
  perform inicializar_periodo('2026-07-01');
  select count(*) into v_n from movimientos where suscripcion_id is not null;
  if v_n <> 1 then
    raise exception 'FALLO: sin cotizacion se esperaba solo la suscripcion en pesos, hay %', v_n;
  end if;

  -- Con cotizacion tarjeta se convierte y guarda el original.
  insert into cotizaciones_usuario (tipo, valor) values ('oficial', 1000), ('tarjeta', 1500);
  perform inicializar_periodo('2026-08-01');
  select * into v_mov from movimientos
  where descripcion like 'Netflix%' and periodo_suscripcion = '2026-08-01';
  if v_mov.monto <> 15000 or v_mov.moneda <> 'USD' or v_mov.monto_original <> 10
     or v_mov.cotizacion <> 1500 or v_mov.tipo_cotizacion <> 'tarjeta' then
    raise exception 'FALLO: conversion de suscripcion en dolares: %', row_to_json(v_mov);
  end if;

  -- Comprometido de la tarjeta: 10 USD * 1500 + 5000 ARS.
  select comprometido into v_n from v_resumen_tarjetas
  where tarjeta_id = 'a8888888-8888-4888-8888-888888888888';
  if v_n <> 20000 then
    raise exception 'FALLO: comprometido esperado 20000, es %', v_n;
  end if;

  -- Un gasto en dolares tiene que ser coherente.
  select cm.id into v_cat from categorias_mensuales cm
  join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join periodos_mes pm on pm.id = fm.periodo_id
  where pm.periodo = '2026-08-01' limit 1;
  insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion,
                           moneda, monto_original, cotizacion, tipo_cotizacion)
  values (auth.uid(), v_cat, 'Libro', 25000, '2026-08-03', 'USD', 20, 1250, 'mep');
  begin
    insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion,
                             moneda, monto_original, cotizacion, tipo_cotizacion)
    values (auth.uid(), v_cat, 'Mal', 100, '2026-08-03', 'USD', 20, 1250, 'mep');
    raise exception 'FALLO: se acepto un gasto en dolares con monto en pesos incoherente';
  exception when check_violation then null;
  end;
  begin
    insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion,
                             moneda, cotizacion)
    values (auth.uid(), v_cat, 'Mal', 100, '2026-08-03', 'ARS', 1250);
    raise exception 'FALLO: se acepto cotizacion en un gasto en pesos';
  exception when check_violation then null;
  end;
end
$$;
reset role;

delete from auth.users where id = '88888888-8888-8888-8888-888888888888';
