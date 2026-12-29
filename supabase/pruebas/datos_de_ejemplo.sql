-- =============================================================================
-- Datos inventados para probar la app. SOLO para el proyecto de pruebas.
-- =============================================================================
-- Se pega en Supabase > SQL Editor del proyecto de PRUEBAS, despues de aplicar
-- las migraciones y crear un usuario. Si el proyecto tiene mas de un usuario o
-- cualquier dato cargado, no hace nada: asi no puede tocar tus datos reales.
--
-- Deja tres meses armados con fondos como los de antes (ahorro, inversion y
-- deuda) para probar tambien como se convierten.
do $$
declare
  v_usuario uuid;
  v_este date := public.mes_actual();
  v_mes date;
  v_periodo uuid;
  v_tarjeta uuid;
  v_banco uuid;
  n integer;
begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Este proyecto tiene que tener un solo usuario. Revisá que sea el de pruebas.';
  end if;
  if exists (select 1 from public.fondos_plantilla) or exists (select 1 from public.periodos_mes)
     or exists (select 1 from public.cuentas) then
    raise exception 'Este proyecto ya tiene datos: no se cargó nada.';
  end if;
  select id into v_usuario from auth.users;
  perform set_config('request.jwt.claim.sub', v_usuario::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_usuario)::text, true);

  insert into public.fondos_plantilla (usuario_id, nombre, monto_sugerido, tipo, prioridad) values
    (v_usuario, 'Casa', 450000, 'gasto', 10),
    (v_usuario, 'Salidas', 150000, 'gasto', 20),
    (v_usuario, 'Préstamo del banco', 80000, 'deuda', 30),
    (v_usuario, 'Vacaciones', 100000, 'ahorro', 40),
    (v_usuario, 'Plazo fijo', 60000, 'inversion', 50);
  insert into public.categorias_plantilla (fondo_plantilla_id, nombre)
  select f.id, c.nombre
  from public.fondos_plantilla f
  join (values ('Casa', 'Supermercado'), ('Casa', 'Farmacia'), ('Salidas', 'Restaurantes'),
               ('Salidas', 'Suscripciones'), ('Préstamo del banco', 'Cuota'),
               ('Vacaciones', 'Vacaciones'), ('Plazo fijo', 'Plazo fijo')) c (fondo, nombre)
    on c.fondo = f.nombre;

  insert into public.cuentas (usuario_id, nombre, tipo, moneda, saldo_inicial, fecha_saldo_inicial)
  values (v_usuario, 'Banco', 'banco', 'ARS', 900000, (v_este - interval '2 months')::date)
  returning id into v_banco;
  insert into public.tarjetas_credito (usuario_id, nombre, limite_total, dia_cierre, dia_vencimiento)
  values (v_usuario, 'Visa', 2000000, 25, 5)
  returning id into v_tarjeta;
  insert into public.suscripciones
    (usuario_id, nombre, monto, tarjeta_id, categoria_plantilla_id, dia_vencimiento)
  select v_usuario, 'Música', 6000, v_tarjeta, c.id, 10
  from public.categorias_plantilla c where c.nombre = 'Suscripciones';

  for n in 0..2 loop
    v_mes := (v_este + make_interval(months => n - 2))::date;
    v_periodo := public.inicializar_periodo(v_mes);
    -- El sueldo se copia del mes anterior y sube todos los meses.
    if n = 0 then
      insert into public.ingresos (periodo_id, descripcion, monto, es_fijo, fecha, cuenta_id)
      values (v_periodo, 'Sueldo', 1000000, true, v_mes, v_banco);
    else
      update public.ingresos set monto = 1000000 + n * 40000
      where periodo_id = v_periodo and descripcion = 'Sueldo';
    end if;
    if n = 1 then
      insert into public.ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
      values (v_periodo, 'Trabajo extra', 120000, false, v_mes + 9);
    end if;
    insert into public.movimientos
      (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago, cuenta_id)
    select v_usuario, cm.id, g.descripcion, g.monto + n * 5000, v_mes, 'debito', v_banco
    from (values ('Supermercado', 'Compra grande', 210000), ('Supermercado', 'Verdulería', 45000),
                 ('Farmacia', 'Farmacia', 28000), ('Restaurantes', 'Cena', 62000))
           g (categoria, descripcion, monto)
    join public.categorias_mensuales cm on cm.nombre = g.categoria
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id and fm.periodo_id = v_periodo;
  end loop;
end
$$;

select periodo, total_ingresos, total_presupuestado, total_gastado, dinero_sin_asignar
from public.v_resumen_periodo order by periodo;
