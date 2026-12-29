-- Las metas no cuentan dos veces lo ahorrado cuando el mes arrastra saldo.

insert into auth.users values ('cccccccc-0000-4000-8000-00000000000a');

set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-00000000000a', false);

insert into fondos_plantilla (nombre, monto_sugerido, tipo, prioridad) values
  ('Viaje', 100, 'ahorro', 1),
  ('Dolares', 50, 'inversion', 2),
  ('Casa', 400, 'gasto', 3);

create function pg_temp.gastar(p_periodo date, p_fondo text, p_monto numeric) returns void
language plpgsql as $$
declare v_cat uuid;
begin
  insert into categorias_mensuales (fondo_mensual_id, nombre, monto_presupuestado)
    select fm.id, 'c' || random(), 0 from fondos_mensuales fm
    join periodos_mes pm on pm.id = fm.periodo_id
    where fm.nombre = p_fondo and pm.periodo = p_periodo
    returning id into v_cat;
  insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion)
    values (auth.uid(), v_cat, 'g', p_monto, p_periodo + 5);
end $$;

create function pg_temp.espera(p_caso text, p_viaje numeric, p_dolares numeric) returns void
language plpgsql as $$
declare v numeric; d numeric;
begin
  select acumulado into v from v_metas_ahorro where nombre = 'Viaje';
  select acumulado into d from v_metas_ahorro where nombre = 'Dolares';
  if v <> p_viaje or d <> p_dolares then
    raise exception 'FALLO %: Viaje % (esperado %), Dolares % (esperado %)',
      p_caso, v, p_viaje, d, p_dolares;
  end if;
end $$;

do $$
declare v_monto numeric;
begin
  perform inicializar_periodo('2026-05-01');
  insert into ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
    select id, 'Sueldo', 550, true, '2026-05-01' from periodos_mes where periodo = '2026-05-01';
  perform pg_temp.gastar('2026-05-01', 'Casa', 400);
  perform pg_temp.espera('primer mes', 100, 50);

  -- Todo el sobrante (150) ya estaba ahorrado: solo suma el aporte del mes.
  perform inicializar_periodo('2026-06-01');
  perform pg_temp.espera('segundo mes', 200, 100);
  -- El fondo del mes sigue recibiendo el sobrante, igual que antes.
  select fm.monto_presupuestado into v_monto from fondos_mensuales fm
    join periodos_mes pm on pm.id = fm.periodo_id
    where fm.nombre = 'Viaje' and pm.periodo = '2026-06-01';
  if v_monto <> 250 then raise exception 'FALLO: el fondo quedo en %', v_monto; end if;

  -- Sobran 30 de Casa (eso si es ahorro nuevo) y se retiran 20 de Viaje.
  perform pg_temp.gastar('2026-06-01', 'Casa', 370);
  perform pg_temp.gastar('2026-06-01', 'Viaje', 20);
  perform pg_temp.espera('retiro', 180, 100);
  perform inicializar_periodo('2026-07-01');
  perform pg_temp.espera('tercer mes', 180 + 30 + 100, 150);

  -- Pasarse en Casa achica el sobrante, pero no agranda la meta.
  perform pg_temp.gastar('2026-07-01', 'Casa', 450);
  perform inicializar_periodo('2026-08-01');
  perform pg_temp.espera('mes excedido', 410, 200);
end
$$;
reset role;

delete from auth.users where id = 'cccccccc-0000-4000-8000-00000000000a';
