-- Pruebas de editar, borrar y pagar compras en cuotas. Usa usuarios nuevos y
-- meses relativos a hoy.

insert into auth.users values
  ('a1a1a1a1-1111-4111-8111-111111111111'),
  ('b2b2b2b2-2222-4222-8222-222222222222');

create or replace function pg_temp.debe_fallar(p_sql text, p_mensaje text)
returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FALLO: se esperaba un error (%)', p_mensaje;
exception
  when others then
    if sqlerrm like 'FALLO:%' then raise; end if;
    if sqlerrm not like '%' || p_mensaje || '%' then
      raise exception 'FALLO: se esperaba "%", llego "%"', p_mensaje, sqlerrm;
    end if;
end
$$;

create or replace function pg_temp.igual(p_real text, p_esperado text, p_que text)
returns void language plpgsql as $$
begin
  if p_real is distinct from p_esperado then
    raise exception 'FALLO: % = %, se esperaba %', p_que, p_real, p_esperado;
  end if;
end
$$;

create or replace function pg_temp.mes(n integer) returns date language sql as
$$ select (public.mes_actual() + make_interval(months => n))::date $$;

-- Edita la compra cambiando solo lo que se pasa.
create or replace function pg_temp.editar(
  p_monto numeric default null, p_cuotas integer default null, p_primer date default null,
  p_desc text default null, p_cat text default null, p_tarjeta text default null
) returns void language sql as $$
  select public.editar_compra_cuotas(
    c.id,
    coalesce((select id from public.tarjetas_credito where nombre = p_tarjeta), c.tarjeta_id),
    coalesce(p_desc, c.descripcion), coalesce(p_monto, c.monto_total),
    coalesce(p_cuotas, c.cantidad_cuotas), c.fecha_compra,
    coalesce(p_primer, c.primer_periodo_impacto),
    coalesce((select id from public.categorias_plantilla where nombre = p_cat), c.categoria_plantilla_id),
    c.es_monto_variable)
  from public.compras_cuotas c;
$$;

-- "monto:cuota/total@mes" de cada cuota cargada, con el mes relativo a hoy.
create or replace function pg_temp.cuotas() returns text language sql as $$
  select string_agg(m.monto || ':' || m.numero_cuota || '/' || m.total_cuotas || '@' ||
    ((extract(year from pm.periodo) - extract(year from public.mes_actual())) * 12
     + extract(month from pm.periodo) - extract(month from public.mes_actual()))::int, ' ' order by pm.periodo)
  from public.movimientos m
  join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
  join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  join public.periodos_mes pm on pm.id = fm.periodo_id
  where m.compra_cuota_id is not null
$$;

create or replace function pg_temp.estado() returns text language sql as $$
  select total_pagado_acumulado || ' pagado, ' || saldo_pendiente || ' falta'
  from public.v_estado_compra_cuotas
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a1a1a1a1-1111-4111-8111-111111111111', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Casa', 1000, 'gasto');
insert into categorias_plantilla (fondo_plantilla_id, nombre)
  select id, n from fondos_plantilla, unnest(array['Electro', 'Muebles']) n;
insert into tarjetas_credito (nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('Visa', 100000, 20, 5), ('Master', 100000, 20, 5);
select inicializar_periodo(pg_temp.mes(0));

select registrar_compra_cuotas(
  (select id from tarjetas_credito where nombre = 'Visa'), 'Telefono', 25000, 5, pg_temp.mes(0),
  (select id from categorias_plantilla where nombre = 'Electro'), false, pg_temp.mes(0));

-- 1. Editar antes de que haya cuotas cargadas: no crea gastos.
select pg_temp.editar(p_monto => 2500);
select pg_temp.igual(pg_temp.cuotas(), null, 'sin cuotas cargadas');
select pg_temp.igual(pg_temp.estado(), '0 pagado, 2500.00 falta', 'estado al editar');

-- 2. Con cuotas cargadas y un recalculo equivocado, corregir el monto rehace todo.
select inicializar_periodo(pg_temp.mes(0));
select inicializar_periodo(pg_temp.mes(1));
select recalcular_cuotas_pendientes((select id from compras_cuotas), 1);
select pg_temp.igual(pg_temp.cuotas(), '0.20:1/5@0 0.20:2/5@1', 'recalculo a 1 peso');
select pg_temp.editar(p_desc => 'Celular');
select pg_temp.igual(pg_temp.cuotas(), '0.20:1/5@0 0.20:2/5@1', 'cambiar el nombre no toca los montos');
select pg_temp.igual(
  (select string_agg(descripcion, ',' order by numero_cuota) from movimientos where compra_cuota_id is not null),
  'Celular (1/5),Celular (2/5)', 'nombre de las cuotas');
select pg_temp.editar(p_monto => 5000);
select pg_temp.igual(pg_temp.cuotas(), '1000.00:1/5@0 1000.00:2/5@1', 'cuotas rehechas');

-- 3. Menos cuotas y otro primer vencimiento: no quedan cuotas viejas.
select pg_temp.editar(p_cuotas => 2, p_primer => pg_temp.mes(1));
select pg_temp.igual(pg_temp.cuotas(), '2500.00:1/2@1', 'cuota corrida un mes');
select pg_temp.editar(p_cuotas => 5, p_primer => pg_temp.mes(0));

-- 4. Cambiar la categoria mueve las cuotas.
select pg_temp.editar(p_cat => 'Muebles');
select pg_temp.igual(
  (select string_agg(distinct cm.nombre, ',') from movimientos m
   join categorias_mensuales cm on cm.id = m.categoria_mensual_id), 'Muebles', 'categoria de las cuotas');
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'Nueva' from fondos_plantilla;
select pg_temp.debe_fallar($q$select pg_temp.editar(p_cat => 'Nueva')$q$, 'no está en el mes');

-- 5. Marcar el resumen como pagado cuenta la cuota como pagada y libera limite.
insert into resumenes_pagados (tarjeta_id, periodo_pago)
  select id, pg_temp.mes(0) from tarjetas_credito where nombre = 'Visa';
select pg_temp.igual(pg_temp.estado(), '1000.00 pagado, 4000.00 falta', 'resumen pagado');
select pg_temp.igual(
  (select comprometido::text from v_resumen_tarjetas where nombre = 'Visa'), '4000.00', 'comprometido');

-- 6. Recalcular reparte solo entre las que faltan.
select recalcular_cuotas_pendientes((select id from compras_cuotas), 800);
select pg_temp.igual(pg_temp.estado(), '1000.00 pagado, 800.00 falta', 'recalculo sin tocar lo pagado');
select pg_temp.igual(pg_temp.cuotas(), '1000.00:1/5@0 200.00:2/5@1', 'cuotas recalculadas');
delete from resumenes_pagados;

-- 7. Mes cerrado: no se cambia el plan ni se borra, pero si el nombre.
select cerrar_periodo(pg_temp.mes(0));
select pg_temp.debe_fallar($q$select pg_temp.editar(p_monto => 9)$q$, 'mes cerrado');
select pg_temp.debe_fallar($q$select pg_temp.editar(p_tarjeta => 'Master')$q$, 'mes cerrado');
select pg_temp.debe_fallar($q$delete from compras_cuotas$q$, 'periodo cerrado');
select pg_temp.editar(p_desc => 'Otro', p_cat => 'Electro');
select pg_temp.igual(
  (select string_agg(m.descripcion || ' ' || cm.nombre, ',' order by numero_cuota) from movimientos m
   join categorias_mensuales cm on cm.id = m.categoria_mensual_id),
  'Celular (1/5) Muebles,Otro (2/5) Electro', 'el mes cerrado queda igual');
select reabrir_periodo(pg_temp.mes(0));

-- 8. Otro usuario no puede editar ni borrar.
select set_config('test.compra', (select id::text from compras_cuotas), false);
select set_config('request.jwt.claim.sub', 'b2b2b2b2-2222-4222-8222-222222222222', false);
select pg_temp.debe_fallar(
  $q$select editar_compra_cuotas(current_setting('test.compra')::uuid, gen_random_uuid(), 'x', 1, 1,
     current_date, current_date, gen_random_uuid())$q$, 'Compra no encontrada');
delete from compras_cuotas where id = current_setting('test.compra')::uuid;
select set_config('request.jwt.claim.sub', 'a1a1a1a1-1111-4111-8111-111111111111', false);
select pg_temp.igual((select count(*)::text from compras_cuotas), '1', 'compra ajena intacta');

-- 9. Borrar la compra se lleva sus cuotas y no vuelven.
delete from compras_cuotas;
select inicializar_periodo(pg_temp.mes(0));
select inicializar_periodo(pg_temp.mes(1));
select pg_temp.igual((select count(*)::text from movimientos), '0', 'cuotas borradas');
select pg_temp.igual(
  (select comprometido::text from v_resumen_tarjetas where nombre = 'Visa'), '0', 'limite liberado');

reset role;
