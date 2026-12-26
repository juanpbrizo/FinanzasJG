-- Pruebas de la Fase 2 (numeros correctos). Corre despues de test_fase1 en la
-- misma base, con usuarios nuevos.

insert into auth.users values
  ('33333333-3333-3333-3333-333333333333'),
  ('44444444-4444-4444-4444-444444444444');

create or replace function pg_temp.debe_fallar(p_sql text, p_motivo text)
returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FALLO: se esperaba un error (%)', p_motivo;
exception
  when raise_exception then
    if sqlerrm like 'FALLO:%' then raise; end if;
  when others then null;
end
$$;

create or replace function pg_temp.igual(p_real numeric, p_esperado numeric, p_que text)
returns void language plpgsql as $$
begin
  if p_real is distinct from p_esperado then
    raise exception 'FALLO: % = %, se esperaba %', p_que, p_real, p_esperado;
  end if;
end
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values
  ('Vivienda', 1000, 'gasto'),
  ('Ahorro', 0, 'ahorro');
insert into categorias_plantilla (fondo_plantilla_id, nombre, monto_sugerido)
  select id, 'Servicios', 500 from fondos_plantilla where nombre = 'Vivienda';
insert into categorias_plantilla (fondo_plantilla_id, nombre, monto_sugerido, activo)
  select id, 'Vieja', 10, false from fondos_plantilla where nombre = 'Vivienda';
insert into tarjetas_credito (nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('Visa', 1000, 20, 5);

-- 1. Redondeo: $100 en 3 cuotas suma exactamente $100 ------------------------
select pg_temp.igual(
  (select sum(monto_cuota_teorico(100, 3, k)) from generate_series(1, 3) k), 100, 'suma 100/3');
select pg_temp.igual(monto_cuota_teorico(100, 3, 3), 33.34, 'ultima cuota 100/3');

-- 2. Inicializacion: monto de categorias, inactivas, ingreso fijo dia 31 -------
select inicializar_periodo('2026-01-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  select id, 'Sueldo', 5000, true, '2026-01-31' from periodos_mes where periodo = '2026-01-01';
insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select cm.id, 'Luz', 300, '2026-01-10' from categorias_mensuales cm where cm.nombre = 'Servicios';

do $$
begin
  if exists (select 1 from categorias_mensuales where nombre = 'Vieja') then
    raise exception 'FALLO: se copio una categoria inactiva';
  end if;
end
$$;
select pg_temp.igual(
  (select monto_presupuestado from categorias_mensuales where nombre = 'Servicios'), 500,
  'monto de la categoria copiado de la plantilla');

-- Se saltea febrero: marzo toma ingresos fijos y sobrante de enero.
select inicializar_periodo('2026-03-01');

do $$
declare v_fecha date;
begin
  select i.fecha into v_fecha
  from ingresos i join periodos_mes pm on pm.id = i.periodo_id
  where pm.periodo = '2026-03-01' and i.descripcion = 'Sueldo';
  if v_fecha is distinct from date '2026-03-31' then
    raise exception 'FALLO: ingreso fijo de marzo con fecha %, se esperaba 2026-03-31', v_fecha;
  end if;
end
$$;

-- Sobrante de enero = 1000 presupuestado - 300 gastado = 700: se arrastra y
-- se asigna al fondo de ahorro, sin inflar los ingresos.
select pg_temp.igual(
  (select saldo_arrastrado from periodos_mes where periodo = '2026-03-01'), 700,
  'saldo arrastrado');
select pg_temp.igual(
  (select fm.monto_presupuestado from fondos_mensuales fm join periodos_mes pm on pm.id = fm.periodo_id
   where pm.periodo = '2026-03-01' and fm.nombre = 'Ahorro'), 700,
  'sobrante asignado al fondo de ahorro');
select pg_temp.igual(
  (select r.total_ingresos from v_resumen_periodo r where r.periodo = '2026-03-01'), 5000,
  'ingresos de marzo sin el sobrante');
select pg_temp.igual(
  (select r.dinero_sin_asignar from v_resumen_periodo r where r.periodo = '2026-03-01'), 4000,
  'sin asignar = 5000 ingresos + 700 arrastrado - 1700 presupuestado');

-- 3. Recalcular saldo alcanza a cuotas futuras -------------------------------
-- Compra de 300 en 3 cuotas desde el mes en curso (que ya existe).
select inicializar_periodo(mes_actual());
select registrar_compra_cuotas(
  (select id from tarjetas_credito), 'TV', 300, 3, mes_actual() - 20,
  (select id from categorias_plantilla where nombre = 'Servicios'), false, mes_actual());
select inicializar_periodo(mes_actual());
select recalcular_cuotas_pendientes((select id from compras_cuotas), 150);
select inicializar_periodo((mes_actual() + interval '1 month')::date);
select inicializar_periodo((mes_actual() + interval '2 months')::date);

select pg_temp.igual(
  (select sum(monto) from movimientos where compra_cuota_id is not null), 150,
  'total de cuotas despues de recalcular saldo');

-- 4. Limite disponible: cuotas de meses ya vencidos no comprometen ---------------
select registrar_compra_cuotas(
  (select id from tarjetas_credito), 'Heladera', 600, 6, mes_actual() - 200,
  (select id from categorias_plantilla where nombre = 'Servicios'), false,
  (mes_actual() - interval '2 months')::date);

-- 'TV' debe 150; 'Heladera' tiene 2 cuotas vencidas de 6 y debe 400.
select pg_temp.igual(
  (select comprometido from v_resumen_tarjetas), 550, 'comprometido de la tarjeta');
select pg_temp.igual(
  (select cuotas_pagadas from v_estado_compra_cuotas where descripcion = 'Heladera'), 2,
  'cuotas pagadas de la heladera');

-- 5. Transferencia contra lo disponible ------------------------------------------
-- En enero Vivienda tiene 1000 presupuestado y 300 gastado: quedan 700.
select pg_temp.debe_fallar(
  $q$select transferir_entre_fondos(
       (select id from periodos_mes where periodo = '2026-01-01'),
       (select fm.id from fondos_mensuales fm join periodos_mes pm on pm.id = fm.periodo_id
        where pm.periodo = '2026-01-01' and fm.nombre = 'Vivienda'),
       (select fm.id from fondos_mensuales fm join periodos_mes pm on pm.id = fm.periodo_id
        where pm.periodo = '2026-01-01' and fm.nombre = 'Ahorro'),
       800)$q$,
  'transferir mas de lo disponible');

select transferir_entre_fondos(
  (select id from periodos_mes where periodo = '2026-01-01'),
  (select fm.id from fondos_mensuales fm join periodos_mes pm on pm.id = fm.periodo_id
   where pm.periodo = '2026-01-01' and fm.nombre = 'Vivienda'),
  (select fm.id from fondos_mensuales fm join periodos_mes pm on pm.id = fm.periodo_id
   where pm.periodo = '2026-01-01' and fm.nombre = 'Ahorro'),
  700);

-- 6. Otro usuario no ve las cuotas -----------------------------------------------
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
select pg_temp.igual((select count(*) from v_cuotas_detalle), 0, 'cuotas visibles para otro usuario');

reset role;
