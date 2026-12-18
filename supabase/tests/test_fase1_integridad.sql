-- Pruebas de la Fase 1 (integridad). Cada bloque falla con una excepcion si
-- la regla no se cumple. Corre como el rol `authenticated`, igual que la app.

insert into auth.users values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

-- Helper de pruebas: ejecuta SQL y exige que falle.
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

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Vivienda', 1000, 'gasto');
insert into categorias_plantilla (fondo_plantilla_id, nombre, monto_sugerido)
  select id, 'Servicios', 500 from fondos_plantilla where nombre = 'Vivienda';
insert into categorias_plantilla (fondo_plantilla_id, nombre, monto_sugerido)
  select id, 'Libre', 0 from fondos_plantilla where nombre = 'Vivienda';
insert into tarjetas_credito (nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('Visa', 100000, 20, 5);
insert into suscripciones (nombre, monto, tarjeta_id, categoria_plantilla_id, dia_vencimiento)
  select 'Netflix', 10, t.id, c.id, 31
  from tarjetas_credito t, categorias_plantilla c where c.nombre = 'Servicios';

-- 1. Suscripciones: no se duplican y el dia 31 cae dentro del mes ------------
select inicializar_periodo('2026-02-01');
select inicializar_periodo('2026-02-01');
select sincronizar_fondos_desde_plantilla('2026-02-01');

do $$
declare v_n integer; v_fecha date;
begin
  select count(*), max(fecha_transaccion) into v_n, v_fecha
  from movimientos where suscripcion_id is not null;
  if v_n <> 1 then
    raise exception 'FALLO: se esperaba 1 cobro de suscripcion, hay %', v_n;
  end if;
  if v_fecha <> date '2026-02-28' then
    raise exception 'FALLO: el cobro del dia 31 en febrero deberia ser 2026-02-28, es %', v_fecha;
  end if;
end
$$;

-- 2. Cierre de mes ------------------------------------------------------------
insert into ingresos (periodo_id, descripcion, monto, fecha)
  select id, 'Sueldo', 5000, '2026-02-10' from periodos_mes where periodo = '2026-02-01';
insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select cm.id, 'Luz', 50, '2026-02-12'
  from categorias_mensuales cm
  join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join periodos_mes pm on pm.id = fm.periodo_id
  where pm.periodo = '2026-02-01' and cm.nombre = 'Libre';
select cerrar_periodo('2026-02-01');

select pg_temp.debe_fallar(
  $q$delete from ingresos where descripcion = 'Sueldo'$q$, 'borrar ingreso de mes cerrado');
select pg_temp.debe_fallar(
  $q$delete from fondos_mensuales$q$, 'borrar fondo de mes cerrado');
select pg_temp.debe_fallar(
  $q$delete from categorias_mensuales$q$, 'borrar categoria de mes cerrado');
select pg_temp.debe_fallar(
  $q$delete from movimientos where descripcion = 'Luz'$q$, 'borrar gasto de mes cerrado');
select pg_temp.debe_fallar(
  $q$update periodos_mes set estado = 'activo' where periodo = '2026-02-01'$q$,
  'reabrir con UPDATE directo');
select pg_temp.debe_fallar(
  $q$delete from periodos_mes where periodo = '2026-02-01'$q$, 'borrar mes cerrado');

do $$
begin
  if (select estado from periodos_mes where periodo = '2026-02-01') <> 'cerrado' then
    raise exception 'FALLO: el periodo deberia seguir cerrado';
  end if;
  if (select count(*) from ingresos) <> 1 then
    raise exception 'FALLO: el ingreso del mes cerrado desaparecio';
  end if;
end
$$;

-- La RPC si reabre, y despues se puede editar.
select reabrir_periodo('2026-02-01');
update ingresos set monto = 5100 where descripcion = 'Sueldo';
select cerrar_periodo('2026-02-01');

-- 3. Categorias en uso no se pueden borrar --------------------------------------
select pg_temp.debe_fallar(
  $q$delete from categorias_plantilla where nombre = 'Servicios'$q$,
  'borrar categoria usada por una suscripcion activa');
select pg_temp.debe_fallar(
  $q$delete from fondos_plantilla where nombre = 'Vivienda'$q$,
  'borrar fondo cuya categoria usa una suscripcion activa');

-- Desactivada la suscripcion, la categoria se puede borrar aunque haya meses
-- cerrados que la referencian (solo se desvincula plantilla_id).
update suscripciones set activa = false;
delete from categorias_plantilla where nombre = 'Libre';
delete from categorias_plantilla where nombre = 'Servicios';

-- 4. v_cargos_sin_categoria -------------------------------------------------------
insert into suscripciones (nombre, monto, tarjeta_id, dia_vencimiento)
  select 'Spotify', 5, id, 10 from tarjetas_credito;

do $$
begin
  if (select count(*) from v_cargos_sin_categoria where tipo = 'suscripcion') <> 1 then
    raise exception 'FALLO: v_cargos_sin_categoria deberia listar a Spotify';
  end if;
end
$$;

-- 5. Aislamiento entre usuarios ------------------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
begin
  if (select count(*) from movimientos) + (select count(*) from v_cargos_sin_categoria) <> 0 then
    raise exception 'FALLO: el usuario 2 ve datos del usuario 1';
  end if;
end
$$;

-- 6. Borrar la cuenta con meses cerrados funciona (cascada) ---------------------
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$
begin
  if (select count(*) from periodos_mes) <> 0 then
    raise exception 'FALLO: quedaron periodos tras borrar la cuenta';
  end if;
end
$$;
