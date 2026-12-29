-- Pruebas de abrir la app a otras personas: primer uso, separacion entre
-- usuarios al ESCRIBIR y al llamar funciones, y borrado de la cuenta.

insert into auth.users values
  ('77777777-7777-4777-8777-777777777771'),
  ('77777777-7777-4777-8777-777777777772');

create or replace function pg_temp.debe_fallar(p_sql text, p_motivo text)
returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FALLO: se esperaba un error (%)', p_motivo;
exception
  when raise_exception then
    if sqlerrm like 'FALLO:%' then raise; end if;
  when others then
    -- 42xxx es SQL mal escrito (salvo 42501, permiso): la prueba no probaria nada.
    if (sqlstate like '42%' and sqlstate <> '42501') or sqlstate like '23502' then
      raise exception 'FALLO: la prueba "%" esta mal escrita: %', p_motivo, sqlerrm;
    end if;
end
$$;

-- Un UPDATE o DELETE sobre filas ajenas no da error: no tiene que tocar ninguna.
create or replace function pg_temp.no_toca_filas(p_sql text)
returns void language plpgsql as $$
declare
  v_n integer;
begin
  execute p_sql;
  get diagnostics v_n = row_count;
  if v_n <> 0 then
    raise exception 'FALLO: % filas ajenas afectadas por: %', v_n, p_sql;
  end if;
exception when insufficient_privilege then
  null; -- Tablas que solo se escriben con funciones (frascos, plata_apartada).
end
$$;

-- 1. Primer uso ----------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777771', false);

select pg_temp.debe_fallar(
  $q$select configurar_inicio('2026-05-01', '2026-05-10', 1000, '[]')$q$, 'sin fondos');
select pg_temp.debe_fallar(
  $q$select configurar_inicio('2026-05-01', '2026-06-10', 1000, '[{"nombre":"Casa"}]')$q$,
  'fecha de otro mes');
-- Si algo falla a mitad de camino no queda nada a medias.
select pg_temp.debe_fallar(
  $q$select configurar_inicio('2026-05-01', '2026-05-10', 1000, '[{"nombre":"Casa"},{"nombre":"Casa"}]')$q$,
  'fondo repetido');

do $$
begin
  if exists (select 1 from fondos_plantilla) or exists (select 1 from periodos_mes) then
    raise exception 'FALLO: quedaron datos de un primer uso que fallo';
  end if;
end
$$;

select configurar_inicio('2026-05-01', '2026-05-10', 1000000, '[
  {"nombre": "Casa", "tipo": "gasto", "monto": 300000, "categorias": ["Alquiler", "Servicios"]},
  {"nombre": "Ocio", "tipo": "gasto", "monto": 100000, "categorias": ["Salidas"]},
  {"nombre": "Ahorro", "tipo": "ahorro", "monto": 100000, "categorias": ["Ahorro del mes"]}
]');

do $$
declare
  v record;
begin
  select * into v from v_resumen_periodo;
  if v.total_ingresos <> 1000000 or v.total_presupuestado <> 400000 then
    raise exception 'FALLO: resumen % / %', v.total_ingresos, v.total_presupuestado;
  end if;
  -- El ahorro nace como frasco y recibe su primer aporte.
  if v.total_apartado <> 100000 or (select saldo from v_frascos where nombre = 'Ahorro') <> 100000 then
    raise exception 'FALLO: el frasco del primer uso';
  end if;
  if (select count(*) from categorias_mensuales) <> 3 then
    raise exception 'FALLO: categorias del mes';
  end if;
end
$$;

select pg_temp.debe_fallar(
  $q$select configurar_inicio('2026-05-01', '2026-05-10', 1000, '[{"nombre":"Otro"}]')$q$,
  'segunda vez');

-- 2. Datos del usuario A: uno de cada tipo -------------------------------------
insert into tarjetas_credito (id, nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('a7000000-0000-4000-8000-000000000001', 'Visa', 1000000, 20, 5);
insert into cuentas (id, nombre, tipo, moneda)
  values ('a7000000-0000-4000-8000-000000000002', 'Banco', 'banco', 'ARS'),
         ('a7000000-0000-4000-8000-000000000003', 'Efectivo', 'efectivo', 'ARS');
insert into movimientos_cuenta (tipo, desde_cuenta_id, hacia_cuenta_id, monto)
  values ('transferencia', 'a7000000-0000-4000-8000-000000000002',
          'a7000000-0000-4000-8000-000000000003', 10);
insert into suscripciones (nombre, monto, tarjeta_id, categoria_plantilla_id, dia_vencimiento)
  select 'Netflix', 5000, 'a7000000-0000-4000-8000-000000000001', id, 10
  from categorias_plantilla where nombre = 'Servicios';
insert into reglas_categoria (patron, categoria_plantilla_id)
  select 'edesur', id from categorias_plantilla where nombre = 'Servicios';
insert into resumenes_pagados (tarjeta_id, periodo_pago)
  values ('a7000000-0000-4000-8000-000000000001', '2026-05-01');
insert into cotizaciones_usuario (tipo, valor) values ('oficial', 1500);
insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago,
                         tarjeta_id, cuenta_id)
  select id, 'Luz', 100, '2026-05-10', 'credito', 'a7000000-0000-4000-8000-000000000001', null
  from categorias_mensuales where nombre = 'Servicios';
select registrar_compra_cuotas('a7000000-0000-4000-8000-000000000001', 'Heladera', 120000, 12,
  '2026-05-02', (select id from categorias_plantilla where nombre = 'Servicios'));
select sincronizar_fondos_desde_plantilla('2026-05-01');
select asignar_a_fondo((select id from periodos_mes),
  (select id from fondos_mensuales where nombre = 'Casa'), 10);
select transferir_entre_fondos((select id from periodos_mes),
  (select id from fondos_mensuales where nombre = 'Casa'),
  (select id from fondos_mensuales where nombre = 'Ocio'), 10);

-- 3. El usuario B no puede escribir nada de A, aunque conozca los ids ----------
reset role;
create temp table ids as
select
  (select id from periodos_mes where usuario_id = u) as periodo,
  (select id from fondos_plantilla where usuario_id = u and nombre = 'Casa') as fondo_pl,
  (select cp.id from categorias_plantilla cp join fondos_plantilla f on f.id = cp.fondo_plantilla_id
    where f.usuario_id = u and cp.nombre = 'Servicios') as cat_pl,
  (select fm.id from fondos_mensuales fm join periodos_mes p on p.id = fm.periodo_id
    where p.usuario_id = u and fm.nombre = 'Casa') as fondo,
  (select fm.id from fondos_mensuales fm join periodos_mes p on p.id = fm.periodo_id
    where p.usuario_id = u and fm.nombre = 'Ocio') as fondo2,
  (select cm.id from categorias_mensuales cm join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    join periodos_mes p on p.id = fm.periodo_id
    where p.usuario_id = u and cm.nombre = 'Servicios') as cat,
  (select cc.id from compras_cuotas cc where cc.descripcion = 'Heladera'
    and cc.tarjeta_id = 'a7000000-0000-4000-8000-000000000001') as compra,
  (select id from movimientos where usuario_id = u and descripcion = 'Luz') as mov,
  'a7000000-0000-4000-8000-000000000001'::uuid as tarjeta,
  'a7000000-0000-4000-8000-000000000002'::uuid as cuenta
from (select '77777777-7777-4777-8777-777777777771'::uuid as u) x;
grant select on ids to authenticated;

-- Foto de todo lo de A para comparar al final.
create or replace function pg_temp.foto_de_a() returns text language plpgsql as $$
declare
  t text;
  v text;
  r text := '';
begin
  for t in select tablename from pg_tables where schemaname = 'public' order by 1 loop
    execute format('select md5(coalesce(string_agg(x::text, %L order by x::text), %L)) from public.%I x',
      '|', '', t) into v;
    r := r || t || '=' || v || ';';
  end loop;
  return r;
end
$$;
create temp table foto as select pg_temp.foto_de_a() as antes;

set role authenticated;
select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777772', false);

do $$
declare
  i ids%rowtype;
  t text;
  q text;
begin
  select * into i from ids;

  -- No ve ni una fila, y ningun update o delete toca nada.
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('select count(*)::text from public.%I', t) into q;
    if q <> '0' then raise exception 'FALLO: B ve % filas en %', q, t; end if;
    perform pg_temp.no_toca_filas(format('delete from public.%I', t));
  end loop;
  perform pg_temp.no_toca_filas(format('update movimientos set monto = 1 where id = %L', i.mov));
  perform pg_temp.no_toca_filas(format('update periodos_mes set estado = ''cerrado'' where id = %L', i.periodo));
  perform pg_temp.no_toca_filas(format('update tarjetas_credito set limite_total = 1 where id = %L', i.tarjeta));

  -- Insertar colgando de datos de A, o a nombre de A.
  foreach q in array array[
    format('insert into periodos_mes (usuario_id, periodo) values (''77777777-7777-4777-8777-777777777771'', ''2026-09-01'')'),
    format('insert into fondos_plantilla (usuario_id, nombre) values (''77777777-7777-4777-8777-777777777771'', ''X'')'),
    format('insert into categorias_plantilla (fondo_plantilla_id, nombre) values (%L, ''X'')', i.fondo_pl),
    format('insert into fondos_mensuales (periodo_id, nombre) values (%L, ''X'')', i.periodo),
    format('insert into categorias_mensuales (fondo_mensual_id, nombre) values (%L, ''X'')', i.fondo),
    format('insert into ingresos (periodo_id, descripcion, monto, fecha) values (%L, ''X'', 1, ''2026-05-01'')', i.periodo),
    format('insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion) values (%L, ''X'', 1, ''2026-05-01'')', i.cat),
    format('insert into compras_cuotas (tarjeta_id, descripcion, monto_total, cantidad_cuotas, fecha_compra, primer_periodo_impacto) values (%L, ''X'', 1, 1, ''2026-05-01'', ''2026-05-01'')', i.tarjeta),
    format('insert into transferencias_fondos (periodo_id, fondo_origen_id, fondo_destino_id, monto) values (%L, %L, %L, 1)', i.periodo, i.fondo, i.fondo2),
    format('insert into suscripciones (nombre, monto, tarjeta_id, dia_vencimiento) values (''X'', 1, %L, 1)', i.tarjeta),
    format('insert into reglas_categoria (patron, categoria_plantilla_id) values (''xxx'', %L)', i.cat_pl),
    format('insert into resumenes_pagados (tarjeta_id, periodo_pago) values (%L, ''2026-06-01'')', i.tarjeta),
    format('insert into movimientos_cuenta (tipo, desde_cuenta_id, monto) values (''egreso'', %L, 1)', i.cuenta),
    -- Funciones con ids de A.
    format('select registrar_compra_cuotas(%L::uuid, ''X'', 100, 2, ''2026-05-01''::date)', i.tarjeta),
    format('select editar_compra_cuotas(%L::uuid, %L::uuid, ''X'', 100, 2, ''2026-05-01''::date, ''2026-05-01''::date, null::uuid)', i.compra, i.tarjeta),
    format('select recalcular_cuotas_pendientes(%L::uuid, 1)', i.compra),
    format('select actualizar_cuota_individual(%L::uuid, 1)', i.mov),
    format('select asignar_a_fondo(%L::uuid, %L::uuid, 1)', i.periodo, i.fondo),
    format('select transferir_entre_fondos(%L::uuid, %L::uuid, %L::uuid, 1)', i.periodo, i.fondo, i.fondo2),
    'select cerrar_periodo(''2026-05-01'')',
    'select reabrir_periodo(''2026-05-01'')'
  ] loop
    perform pg_temp.debe_fallar(q, 'B escribe en lo de A: ' || q);
  end loop;

  -- Con mes, tarjeta y categoria propios tampoco puede engancharse a lo de A.
  perform configurar_inicio('2026-05-01', '2026-05-10', 0, '[{"nombre":"Mio","categorias":["Mia"]}]');
  insert into tarjetas_credito (id, nombre, dia_cierre, dia_vencimiento)
    values ('b7000000-0000-4000-8000-000000000001', 'Mia', 1, 10);
  foreach q in array array[
    format('insert into suscripciones (nombre, monto, tarjeta_id, categoria_plantilla_id, dia_vencimiento) values (''X'', 1, ''b7000000-0000-4000-8000-000000000001'', %L, 1)', i.cat_pl),
    format('insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion, cuenta_id) select id, ''X'', 1, ''2026-05-01'', %L from categorias_mensuales', i.cuenta),
    format('insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago, tarjeta_id) select id, ''X'', 1, ''2026-05-01'', ''credito'', %L from categorias_mensuales', i.tarjeta),
    format('insert into ingresos (periodo_id, descripcion, monto, fecha, cuenta_id) select id, ''X'', 1, ''2026-05-01'', %L from periodos_mes', i.cuenta),
    format('select registrar_compra_cuotas(''b7000000-0000-4000-8000-000000000001''::uuid, ''X'', 100, 2, ''2026-05-01''::date, %L::uuid)', i.cat_pl),
    format('select asignar_a_fondo((select id from periodos_mes), %L::uuid, 1)', i.fondo)
  ] loop
    perform pg_temp.debe_fallar(q, 'B se engancha a lo de A: ' || q);
  end loop;
end
$$;

-- 4. B borra su cuenta: no queda nada suyo y lo de A sigue igual ---------------
select eliminar_mi_cuenta();
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = '77777777-7777-4777-8777-777777777772') then
    raise exception 'FALLO: el usuario B sigue existiendo';
  end if;
  if pg_temp.foto_de_a() <> (select antes from foto) then
    raise exception 'FALLO: cambiaron datos ajenos. Antes %, despues %',
      (select antes from foto), pg_temp.foto_de_a();
  end if;
end
$$;

-- 5. A borra su cuenta con tarjeta en uso, compra en cuotas y un mes cerrado ---
set role authenticated;
select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777771', false);
select pg_temp.debe_fallar(
  $q$delete from tarjetas_credito where nombre = 'Visa'$q$, 'tarjeta con suscripcion');
select cerrar_periodo('2026-05-01');
select eliminar_mi_cuenta();
reset role;
do $$
declare
  t text;
  v_n integer;
begin
  for t in
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'usuario_id'
      and table_name in (select tablename from pg_tables where schemaname = 'public')
  loop
    execute format('select count(*) from public.%I where usuario_id = %L', t,
      '77777777-7777-4777-8777-777777777771') into v_n;
    if v_n > 0 then raise exception 'FALLO: quedaron % filas en %', v_n, t; end if;
  end loop;
end
$$;

-- 6. Sin sesion no se borra nada ----------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.debe_fallar('select eliminar_mi_cuenta()', 'sin sesion');
reset role;
