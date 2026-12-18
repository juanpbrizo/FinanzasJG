-- Pruebas de F4: tarjeta en los gastos en un pago.

insert into auth.users values ('66666666-6666-6666-6666-666666666666'), ('77777777-7777-7777-7777-777777777777');

set role authenticated;
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
insert into fondos_plantilla (nombre, monto_sugerido) values ('General', 1000);
insert into tarjetas_credito (id, nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('a6666666-6666-4666-8666-666666666666', 'Visa', 100000, 25, 5);
select inicializar_periodo('2026-07-01');

do $$
declare
  v_cat uuid;
begin
  select cm.id into v_cat from categorias_mensuales cm limit 1;
  if v_cat is null then
    -- La plantilla no trae categorias: se crea una en el mes.
    insert into categorias_mensuales (fondo_mensual_id, nombre, monto_presupuestado)
      select id, 'Varios', 0 from fondos_mensuales limit 1
      returning id into v_cat;
  end if;

  insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago, tarjeta_id)
  values (auth.uid(), v_cat, 'Zapatillas', 500, '2026-07-10', 'credito', 'a6666666-6666-4666-8666-666666666666');

  begin
    insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago, tarjeta_id)
    values (auth.uid(), v_cat, 'Kiosco', 100, '2026-07-10', 'efectivo', 'a6666666-6666-4666-8666-666666666666');
    raise exception 'FALLO: se acepto tarjeta en un gasto en efectivo';
  exception when check_violation then null;
  end;
end
$$;

-- Otro usuario no puede usar la tarjeta ajena.
select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', false);
insert into fondos_plantilla (nombre, monto_sugerido) values ('General', 1000);
select inicializar_periodo('2026-07-01');
do $$
declare
  v_cat uuid;
begin
  -- RLS solo deja ver las categorias propias.
  select cm.id into v_cat from categorias_mensuales cm limit 1;
  if v_cat is null then
    insert into categorias_mensuales (fondo_mensual_id, nombre, monto_presupuestado)
      select id, 'Varios', 0 from fondos_mensuales limit 1
      returning id into v_cat;
  end if;
  begin
    insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago, tarjeta_id)
    values (auth.uid(), v_cat, 'Robo', 1, '2026-07-10', 'credito', 'a6666666-6666-4666-8666-666666666666');
    raise exception 'FALLO: se acepto la tarjeta de otro usuario';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;

-- Marca de pagado: se puede marcar el resumen propio, no el de otra persona.
set role authenticated;
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
insert into resumenes_pagados (tarjeta_id, periodo_pago)
  values ('a6666666-6666-4666-8666-666666666666', '2026-08-01');
select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', false);
do $$
begin
  if exists (select 1 from resumenes_pagados) then
    raise exception 'FALLO: otro usuario ve resumenes pagados ajenos';
  end if;
  begin
    insert into resumenes_pagados (tarjeta_id, periodo_pago)
      values ('a6666666-6666-4666-8666-666666666666', '2026-09-01');
    raise exception 'FALLO: se marco como pagado el resumen de una tarjeta ajena';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;

-- Limpieza: las demas pruebas cuentan filas de toda la base.
delete from auth.users
where id in ('66666666-6666-6666-6666-666666666666', '77777777-7777-7777-7777-777777777777');
