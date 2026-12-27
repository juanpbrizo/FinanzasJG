-- Pruebas de compras en cuotas en dolares.

insert into auth.users values ('c6c6c6c6-6666-4666-8666-666666666666');

create or replace function pg_temp.igual(p_real text, p_esperado text, p_que text)
returns void language plpgsql as $$
begin
  if p_real is distinct from p_esperado then
    raise exception 'FALLO: % = %, se esperaba %', p_que, p_real, p_esperado;
  end if;
end
$$;

create or replace function pg_temp.compra() returns text language sql as $$
  select concat_ws(' ', monto_total, moneda, monto_original, cotizacion, tipo_cotizacion)
  from public.compras_cuotas
$$;

create or replace function pg_temp.cuotas() returns text language sql as $$
  select string_agg(monto::text, ' ' order by numero_cuota)
  from public.movimientos where compra_cuota_id is not null
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'c6c6c6c6-6666-4666-8666-666666666666', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Casa', 1000, 'gasto');
insert into categorias_plantilla (fondo_plantilla_id, nombre) select id, 'Electro' from fondos_plantilla;
insert into tarjetas_credito (nombre, limite_total, dia_cierre, dia_vencimiento)
  values ('Visa', 10000000, 20, 5);

-- 1. Se registra en dolares y las cuotas salen en pesos.
select registrar_compra_cuotas(
  p_tarjeta_id => (select id from tarjetas_credito), p_descripcion => 'Notebook',
  p_monto_total => 750000, p_cantidad_cuotas => 3, p_fecha_compra => mes_actual(),
  p_categoria_plantilla_id => (select id from categorias_plantilla),
  p_primer_periodo_impacto => mes_actual(),
  p_moneda => 'USD', p_monto_original => 500, p_cotizacion => 1500, p_tipo_cotizacion => 'tarjeta');
select inicializar_periodo(mes_actual());
select inicializar_periodo(mes_actual());
select pg_temp.igual(pg_temp.compra(), '750000.00 USD 500.00 1500.0000 tarjeta', 'compra en dolares');
select pg_temp.igual(pg_temp.cuotas(), '250000.00', 'cuota en pesos');

-- 2. Corregir la cotizacion rehace las cuotas.
select editar_compra_cuotas(
  p_compra_cuota_id => id, p_tarjeta_id => tarjeta_id, p_descripcion => descripcion,
  p_monto_total => 900000, p_cantidad_cuotas => 3, p_fecha_compra => fecha_compra,
  p_primer_periodo_impacto => primer_periodo_impacto, p_categoria_plantilla_id => categoria_plantilla_id,
  p_moneda => 'USD', p_monto_original => 500, p_cotizacion => 1800, p_tipo_cotizacion => 'manual')
from compras_cuotas;
select pg_temp.igual(pg_temp.compra(), '900000.00 USD 500.00 1800.0000 manual', 'cotizacion corregida');
select pg_temp.igual(pg_temp.cuotas(), '300000.00', 'cuota rehecha');

-- 3. Los pesos tienen que coincidir con los dolares por la cotizacion.
do $$
begin
  update compras_cuotas set monto_total = 1;
  raise exception 'FALLO: se acepto un monto en pesos que no coincide';
exception when check_violation then null;
end
$$;

-- 4. Una app vieja (sin los datos de moneda) la deja en pesos.
select editar_compra_cuotas(
  p_compra_cuota_id => id, p_tarjeta_id => tarjeta_id, p_descripcion => descripcion,
  p_monto_total => 600, p_cantidad_cuotas => 3, p_fecha_compra => fecha_compra,
  p_primer_periodo_impacto => primer_periodo_impacto, p_categoria_plantilla_id => categoria_plantilla_id)
from compras_cuotas;
select pg_temp.igual(pg_temp.compra(), '600.00 ARS', 'vuelve a pesos');
select pg_temp.igual(pg_temp.cuotas(), '200.00', 'cuota en pesos otra vez');
reset role;
