-- Uso sin fondos: plata libre, tags y volver a usar fondos.

insert into auth.users values
  ('5f5f5f5f-0000-4000-8000-000000000001'),
  ('5f5f5f5f-0000-4000-8000-000000000002');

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
create function pg_temp.mes(p date) returns uuid language sql as
  $$ select id from periodos_mes where periodo = p $$;
create function pg_temp.libre(p date) returns numeric language sql as
  $$ select libre from v_plata_sin_fondos where periodo_id = pg_temp.mes(p) $$;
create function pg_temp.sin_asignar(p date) returns numeric language sql as
  $$ select dinero_sin_asignar from v_resumen_periodo where periodo = p $$;
create function pg_temp.frasco(n text) returns uuid language sql as
  $$ select id from frascos where nombre = n $$;
create function pg_temp.gastar(p date, n text, m numeric) returns void language sql as $$
  insert into movimientos (categoria_mensual_id, descripcion, monto, fecha_transaccion)
  select cm.id, 'g', m, p + 5 from categorias_mensuales cm
  join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  where fm.periodo_id = pg_temp.mes(p) and cm.nombre = n
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '5f5f5f5f-0000-4000-8000-000000000001', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo)
  values ('Casa', 900, 'gasto'), ('Bonos', 50, 'inversion');
insert into categorias_plantilla (fondo_plantilla_id, nombre)
  select id, case nombre when 'Casa' then 'Super' else 'Compra' end from fondos_plantilla;
select inicializar_periodo('2026-05-01');
insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
  values (pg_temp.mes('2026-05-01'), 'Sueldo', 1000, true, '2026-05-01');
select pg_temp.gastar('2026-05-01', 'Super', 200);
insert into frascos (nombre) values ('Mudanza');

-- 1. Con fondos nada cambia ------------------------------------------------------
select pg_temp.igual((select count(*) from v_plata_sin_fondos), 0, 'con fondos la vista no tiene filas');
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Mudanza'),
  pg_temp.mes('2026-05-01'), 51)$$, 'No alcanza: sin asignar hay $ 50,00.');

-- 2. Sin fondos: 1000 - 200 gastados - 50 que siguen en el fondo de inversion ----
insert into preferencias_usuario (usa_fondos) values (false);
select pg_temp.igual(pg_temp.libre('2026-05-01'), 750, 'plata libre');
select mover_plata_frasco(pg_temp.frasco('Mudanza'), pg_temp.mes('2026-05-01'), 300);
select pg_temp.igual(pg_temp.libre('2026-05-01'), 450, 'guardar baja la plata libre');
select pg_temp.debe_fallar($$select mover_plata_frasco(pg_temp.frasco('Mudanza'),
  pg_temp.mes('2026-05-01'), 451)$$, 'No alcanza%450,00.');

-- 3. Tags ------------------------------------------------------------------------
select crear_tag('  Regalos   de  fin de año ', pg_temp.mes('2026-05-01'));
select pg_temp.gastar('2026-05-01', 'Regalos de fin de año', 100);
select pg_temp.igual(pg_temp.libre('2026-05-01'), 350, 'el gasto con un tag nuevo baja la plata libre');
-- El mismo nombre no crea otro, y uno que ya era categoria se reusa.
select crear_tag('REGALOS de fin de año', pg_temp.mes('2026-05-01'));
select crear_tag('super', pg_temp.mes('2026-05-01'));
select pg_temp.igual((select count(*) from categorias_plantilla), 3, 'no se repiten tags');
select pg_temp.igual((select count(*) from fondos_plantilla where para_tags), 1, 'un fondo para tags');
-- Una categoria de un fondo de inversion no sirve de tag: se crea aparte.
select crear_tag('Compra');
select pg_temp.igual((select count(*) from categorias_plantilla where nombre = 'Compra'), 2,
  'tag aparte del fondo de inversion');
select pg_temp.debe_fallar($$select crear_tag('   ')$$, 'El tag tiene que%');
select pg_temp.debe_fallar($$select crear_tag(repeat('x', 41))$$, 'El tag tiene que%');

-- 4. Mes siguiente: pasa lo que quedo, con aporte automatico sobre la plata libre -
update frascos set aporte_automatico = 1100;
select inicializar_periodo('2026-06-01');
select pg_temp.igual((select saldo from v_frascos where nombre = 'Mudanza'), 1400,
  'el aporte automatico usa la plata libre');
-- 1000 + (1000 - 300 - 300) - 1100 - (50 + 50 de inversion)
select pg_temp.igual(pg_temp.libre('2026-06-01'), 200, 'plata libre del mes siguiente');
select pg_temp.igual((select count(*) from categorias_mensuales cm
  join fondos_mensuales fm on fm.id = cm.fondo_mensual_id
  where fm.periodo_id = pg_temp.mes('2026-06-01') and cm.nombre like 'Regalos%'), 1,
  'los tags pasan al mes nuevo');

-- 5. Volver a los fondos no pierde nada ------------------------------------------
update preferencias_usuario set usa_fondos = true;
select pg_temp.igual((select count(*) from v_plata_sin_fondos), 0, 'vuelve el modo con fondos');
select pg_temp.igual((select sum(monto) from movimientos), 300, 'los gastos siguen');
-- 1000 + 400 - 1100 - 900 de Casa - 100 de Bonos
select pg_temp.igual(pg_temp.sin_asignar('2026-06-01'), -700, 'sin asignar como siempre');

-- 6. Mes cerrado y datos de otra persona -----------------------------------------
select cerrar_periodo('2026-05-01');
select pg_temp.debe_fallar($$select crear_tag('Otro', pg_temp.mes('2026-05-01'))$$, 'El mes está cerrado%');
select set_config('prueba.mes', pg_temp.mes('2026-06-01')::text, false);
select set_config('request.jwt.claim.sub', '5f5f5f5f-0000-4000-8000-000000000002', false);
select pg_temp.igual((select count(*) from preferencias_usuario), 0, 'preferencias ajenas');
select pg_temp.debe_fallar($$select crear_tag('Otro', current_setting('prueba.mes')::uuid)$$,
  'El mes todavía no está armado.');
select pg_temp.debe_fallar($$insert into preferencias_usuario (usuario_id, usa_fondos)
  values ('5f5f5f5f-0000-4000-8000-000000000001', false)$$, '%row-level security%');
-- Cuenta nueva sin fondos: el primer tag crea su fondo.
select crear_tag('Comida');
select pg_temp.igual((select count(*) from fondos_plantilla where nombre = 'Gastos' and para_tags), 1,
  'cuenta nueva');
reset role;
