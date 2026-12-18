-- Pruebas de F3: metas de ahorro.

insert into auth.users values ('bbbbbbbb-0000-4000-8000-000000000000');

set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-4000-8000-000000000000', false);
insert into fondos_plantilla (id, nombre, monto_sugerido, tipo, meta_monto, meta_fecha, meta_inicial)
  values ('eb000000-0000-4000-8000-000000000001', 'Viaje', 10000, 'ahorro', 100000, '2027-06-01', 5000);
insert into fondos_plantilla (nombre, monto_sugerido, tipo) values ('Casa', 50000, 'gasto');

do $$
declare
  v_meta record;
  v_cat uuid;
begin
  -- Una meta en un fondo de gasto no tiene sentido.
  begin
    update fondos_plantilla set meta_monto = 10 where nombre = 'Casa';
    raise exception 'FALLO: se acepto una meta en un fondo de gasto';
  exception when check_violation then null;
  end;

  perform inicializar_periodo('2026-07-01', false);
  perform inicializar_periodo('2026-08-01', false);

  -- Se saca plata del fondo en agosto.
  insert into categorias_mensuales (fondo_mensual_id, nombre, monto_presupuestado)
    select fm.id, 'Retiro', 0 from fondos_mensuales fm
    join periodos_mes pm on pm.id = fm.periodo_id
    where fm.nombre = 'Viaje' and pm.periodo = '2026-08-01'
    returning id into v_cat;
  insert into movimientos (usuario_id, categoria_mensual_id, descripcion, monto, fecha_transaccion)
    values (auth.uid(), v_cat, 'Pasaje', 3000, '2026-08-10');

  select * into v_meta from v_metas_ahorro where plantilla_id = 'eb000000-0000-4000-8000-000000000001';
  if v_meta.acumulado <> 5000 + 10000 + 10000 - 3000 or v_meta.meses <> 2 then
    raise exception 'FALLO: acumulado %, meses %', v_meta.acumulado, v_meta.meses;
  end if;
  if exists (select 1 from v_metas_ahorro where nombre = 'Casa') then
    raise exception 'FALLO: los fondos de gasto no son metas';
  end if;
end
$$;
reset role;

delete from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000000';
