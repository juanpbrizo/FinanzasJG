-- Pruebas de F2: cuentas y saldos.

insert into auth.users values ('99999999-9999-9999-9999-999999999999'), ('aaaaaaaa-0000-4000-8000-000000000000');

set role authenticated;
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);
insert into fondos_plantilla (nombre, monto_sugerido) values ('General', 1000);
insert into cuentas (id, nombre, tipo, moneda, saldo_inicial, fecha_saldo_inicial) values
  ('d9999999-0000-4000-8000-000000000001', 'Banco', 'banco', 'ARS', 1000, '2026-07-01'),
  ('d9999999-0000-4000-8000-000000000002', 'Efectivo', 'efectivo', 'ARS', 0, '2026-07-01'),
  ('d9999999-0000-4000-8000-000000000003', 'Dólares', 'efectivo', 'USD', 100, '2026-07-01');
select inicializar_periodo('2026-07-01');

do $$
declare
  v_cat uuid;
  v_periodo uuid;
  v_saldo numeric;
begin
  select cm.id into v_cat from categorias_mensuales cm limit 1;
  if v_cat is null then
    insert into categorias_mensuales (fondo_mensual_id, nombre, monto_presupuestado)
      select id, 'Varios', 0 from fondos_mensuales limit 1 returning id into v_cat;
  end if;
  select id into v_periodo from periodos_mes where periodo = '2026-07-01';

  -- Sueldo al banco, super desde el banco, un gasto viejo que no cuenta.
  insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha, cuenta_id)
    values (v_periodo, 'Sueldo', 5000, true, '2026-07-01', 'd9999999-0000-4000-8000-000000000001');
  insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago, cuenta_id)
    values (auth.uid(), v_cat, 'Super', 700, '2026-07-05', 'debito', 'd9999999-0000-4000-8000-000000000001'),
           (auth.uid(), v_cat, 'Viejo', 50, '2026-06-30', 'debito', 'd9999999-0000-4000-8000-000000000001');
  -- Retiro 300 al efectivo; compro 10 USD con 15000... con 1500 pesos.
  insert into movimientos_cuenta (tipo, desde_cuenta_id, hacia_cuenta_id, monto, fecha)
    values ('transferencia', 'd9999999-0000-4000-8000-000000000001', 'd9999999-0000-4000-8000-000000000002', 300, '2026-07-06');
  insert into movimientos_cuenta (tipo, desde_cuenta_id, hacia_cuenta_id, monto, monto_destino, fecha)
    values ('transferencia', 'd9999999-0000-4000-8000-000000000001', 'd9999999-0000-4000-8000-000000000003', 1500, 1, '2026-07-07');
  -- Gasto en dolares desde la cuenta en dolares.
  insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion,
                           moneda, monto_original, cotizacion, tipo_cotizacion, cuenta_id)
    values (auth.uid(), v_cat, 'Libro', 15000, '2026-07-08', 'USD', 10, 1500, 'mep', 'd9999999-0000-4000-8000-000000000003');

  select saldo into v_saldo from v_saldos_cuentas where cuenta_id = 'd9999999-0000-4000-8000-000000000001';
  if v_saldo <> 1000 + 5000 - 700 - 300 - 1500 then
    raise exception 'FALLO: saldo del banco %', v_saldo;
  end if;
  select saldo into v_saldo from v_saldos_cuentas where cuenta_id = 'd9999999-0000-4000-8000-000000000003';
  if v_saldo <> 100 + 1 - 10 then
    raise exception 'FALLO: saldo en dolares %', v_saldo;
  end if;

  -- Una cuenta en dolares no acepta gastos en pesos ni ingresos.
  begin
    insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion, cuenta_id)
      values (auth.uid(), v_cat, 'Mal', 10, '2026-07-08', 'd9999999-0000-4000-8000-000000000003');
    raise exception 'FALLO: gasto en pesos en cuenta en dolares';
  exception when check_violation then null;
  end;
  begin
    insert into ingresos (periodo_id, descripcion, monto, cuenta_id)
      values (v_periodo, 'Mal', 10, 'd9999999-0000-4000-8000-000000000003');
    raise exception 'FALLO: ingreso en cuenta en dolares';
  exception when check_violation then null;
  end;
end
$$;

-- El sueldo fijo se copia al mes siguiente con su cuenta.
select inicializar_periodo('2026-08-01');
do $$
begin
  if not exists (
    select 1 from ingresos i join periodos_mes pm on pm.id = i.periodo_id
    where pm.periodo = '2026-08-01' and i.descripcion = 'Sueldo'
      and i.cuenta_id = 'd9999999-0000-4000-8000-000000000001'
  ) then
    raise exception 'FALLO: el ingreso fijo copiado perdio la cuenta';
  end if;
end
$$;

-- Otro usuario no ve ni usa las cuentas ajenas.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000000', false);
do $$
begin
  if exists (select 1 from cuentas) or exists (select 1 from v_saldos_cuentas) then
    raise exception 'FALLO: se ven cuentas ajenas';
  end if;
  begin
    insert into movimientos_cuenta (tipo, hacia_cuenta_id, monto)
      values ('ingreso', 'd9999999-0000-4000-8000-000000000001', 1);
    raise exception 'FALLO: se movio plata a una cuenta ajena';
  exception when insufficient_privilege then null;
  end;
end
$$;
reset role;

delete from auth.users where id in ('99999999-9999-9999-9999-999999999999', 'aaaaaaaa-0000-4000-8000-000000000000');
