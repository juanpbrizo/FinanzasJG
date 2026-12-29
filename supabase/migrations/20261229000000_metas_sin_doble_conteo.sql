-- Metas de ahorro: no contar dos veces lo que ya estaba ahorrado.
--
-- Al armar un mes, lo que sobro del anterior se suma al primer fondo de
-- ahorro/inversion. Ese sobrante incluye lo que los fondos de ahorro ya tenian,
-- y v_metas_ahorro suma lo asignado en todos los meses: con 100 por mes, al
-- segundo mes la meta marcaba 300 en vez de 200.
--
-- Ahora cada fondo mensual recuerda cuanto de su monto ya estaba ahorrado y la
-- meta lo descuenta. El monto del fondo y el resumen del mes no cambian.

-- -----------------------------------------------------------------------------
-- 1. Cuanto del monto del fondo ya estaba contado en las metas
-- -----------------------------------------------------------------------------
alter table public.fondos_mensuales
  add column ahorro_arrastrado numeric(14, 2) not null default 0
    check (ahorro_arrastrado >= 0);

comment on column public.fondos_mensuales.ahorro_arrastrado is
  'Parte de monto_presupuestado que ya estaba en fondos de ahorro/inversion el mes anterior. Las metas la descuentan.';

-- Saldo de un mes en los fondos que cuentan para las metas (los mismos que
-- muestra v_metas_ahorro). Interna: la usan inicializar_periodo y esta migracion.
create function public.fn_saldo_en_metas(p_periodo_id uuid)
returns numeric language sql stable security invoker set search_path = '' as $$
  select greatest(coalesce(sum(fm.monto_presupuestado - coalesce(g.gastado, 0)), 0), 0)
  from public.fondos_mensuales fm
  join public.fondos_plantilla fp on fp.id = fm.plantilla_id
  left join lateral (
    select sum(m.monto) as gastado
    from public.categorias_mensuales cm
    join public.movimientos m on m.categoria_mensual_id = cm.id
    where cm.fondo_mensual_id = fm.id
  ) g on true
  where fm.periodo_id = p_periodo_id
    and fp.activo and fp.tipo in ('ahorro', 'inversion');
$$;

revoke execute on function public.fn_saldo_en_metas(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. La meta descuenta lo que ya estaba contado
-- -----------------------------------------------------------------------------
create or replace view public.v_metas_ahorro
with (security_invoker = true) as
with por_mes as (
  select
    fm.plantilla_id,
    pm.periodo,
    fm.monto_presupuestado - fm.ahorro_arrastrado as monto_presupuestado,
    coalesce((
      select sum(m.monto)
      from public.movimientos m
      join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
      where cm.fondo_mensual_id = fm.id
    ), 0) as retirado
  from public.fondos_mensuales fm
  join public.periodos_mes pm on pm.id = fm.periodo_id
  where fm.plantilla_id is not null
)
select
  fp.id as plantilla_id,
  fp.nombre,
  fp.tipo,
  fp.monto_sugerido,
  fp.meta_monto,
  fp.meta_fecha,
  fp.meta_inicial,
  fp.meta_inicial + coalesce(sum(pmes.monto_presupuestado - pmes.retirado), 0) as acumulado,
  count(pmes.periodo) as meses
from public.fondos_plantilla fp
left join por_mes pmes on pmes.plantilla_id = fp.id
where fp.tipo in ('ahorro', 'inversion') and fp.activo
group by fp.id;

comment on view public.v_metas_ahorro is
  'Fondos de ahorro/inversion con su meta y lo acumulado: inicial + asignado - retirado en todos los meses, sin repetir lo que se arrastra de un mes a otro.';

-- -----------------------------------------------------------------------------
-- 3. Armar el mes: igual que antes, pero anota cuanto ya estaba ahorrado
-- -----------------------------------------------------------------------------
create or replace function public.inicializar_periodo(
  p_periodo date,
  p_arrastrar_saldos boolean default true
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
  v_anterior public.periodos_mes%rowtype;
  v_fondo_plantilla record;
  v_fondo_mensual_id uuid;
  v_fondo_ahorro_id uuid;
  v_ultimo_dia integer;
  v_sobrante numeric := 0;
  v_arrastre numeric := 0;
  v_gastado_anterior numeric := 0;
  v_ya_ahorrado numeric := 0;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  if extract(day from p_periodo) <> 1 then
    raise exception 'Periodo debe ser dia 1 del mes';
  end if;

  v_ultimo_dia := extract(day from (p_periodo + interval '1 month' - interval '1 day'))::integer;

  select id into v_periodo_id
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo = p_periodo;

  if v_periodo_id is not null then
    perform public.liquidar_cuotas_tarjetas_periodo(p_periodo);
    perform public.liquidar_suscripciones_periodo(p_periodo);
    return v_periodo_id;
  end if;

  -- Ultimo mes existente antes de este (no necesariamente el inmediato).
  select * into v_anterior
  from public.periodos_mes
  where usuario_id = v_usuario_id and periodo < p_periodo
  order by periodo desc
  limit 1;

  if found and p_arrastrar_saldos then
    select coalesce(sum(m.monto), 0) into v_gastado_anterior
    from public.movimientos m
    join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    where fm.periodo_id = v_anterior.id;

    select coalesce(sum(monto_presupuestado), 0) - v_gastado_anterior into v_sobrante
    from public.fondos_mensuales
    where periodo_id = v_anterior.id;
  end if;

  insert into public.periodos_mes (usuario_id, periodo, estado, inicializado_at, arrastra_saldo)
  values (v_usuario_id, p_periodo, 'borrador', now(), p_arrastrar_saldos)
  returning id into v_periodo_id;

  for v_fondo_plantilla in
    select * from public.fondos_plantilla
    where usuario_id = v_usuario_id and activo = true
    order by prioridad asc, nombre asc
  loop
    insert into public.fondos_mensuales (periodo_id, plantilla_id, nombre, monto_presupuestado, tipo, prioridad)
    values (v_periodo_id, v_fondo_plantilla.id, v_fondo_plantilla.nombre,
            v_fondo_plantilla.monto_sugerido, v_fondo_plantilla.tipo, v_fondo_plantilla.prioridad)
    returning id into v_fondo_mensual_id;

    if v_fondo_ahorro_id is null and v_fondo_plantilla.tipo in ('ahorro', 'inversion') then
      v_fondo_ahorro_id := v_fondo_mensual_id;
    end if;

    insert into public.categorias_mensuales (fondo_mensual_id, plantilla_id, nombre, monto_presupuestado)
    select v_fondo_mensual_id, cp.id, cp.nombre, cp.monto_sugerido
    from public.categorias_plantilla cp
    where cp.fondo_plantilla_id = v_fondo_plantilla.id and cp.activo = true
    order by cp.nombre asc;
  end loop;

  if v_anterior.id is not null then
    insert into public.ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
    select
      v_periodo_id,
      i.descripcion,
      i.monto,
      true,
      p_periodo + (least(extract(day from i.fecha)::integer, v_ultimo_dia) - 1)
    from public.ingresos i
    where i.periodo_id = v_anterior.id and i.es_fijo = true;
  end if;

  -- Lo que viene de los meses anteriores lo calcula la vista. Si hay un fondo de
  -- ahorro/inversion se le asigna el presupuesto que no se gasto, sin pasarse de
  -- la plata que realmente quedo.
  select r.saldo_arrastrado into v_arrastre
  from public.v_resumen_periodo r
  where r.periodo_id = v_periodo_id;

  v_sobrante := round(least(v_sobrante, coalesce(v_arrastre, 0)), 2);

  if v_sobrante > 0 and v_fondo_ahorro_id is not null then
    -- Del sobrante, lo que ya estaba en las metas no es ahorro nuevo.
    v_ya_ahorrado := public.fn_saldo_en_metas(v_anterior.id);

    update public.fondos_mensuales
    set monto_presupuestado = monto_presupuestado + v_sobrante,
        ahorro_arrastrado = least(v_sobrante, v_ya_ahorrado)
    where id = v_fondo_ahorro_id;
  end if;

  perform public.liquidar_cuotas_tarjetas_periodo(p_periodo);
  perform public.liquidar_suscripciones_periodo(p_periodo);

  return v_periodo_id;
end;
$$;

comment on function public.inicializar_periodo(date, boolean) is
  'Crea el mes desde la plantilla, trae ingresos fijos y saldo arrastrado del ultimo mes, y liquida cuotas y suscripciones.';

revoke execute on function public.inicializar_periodo(date, boolean) from public, anon;
grant execute on function public.inicializar_periodo(date, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Meses ya armados
-- -----------------------------------------------------------------------------
-- No quedo guardado cuanto se arrastro, asi que se reconstruye con los datos de
-- hoy: nunca mas que lo que el fondo tiene por encima de su monto sugerido.
-- Tambien alcanza a los meses cerrados: no cambia ningun monto cargado.
alter table public.fondos_mensuales disable trigger tr_bloquear_cambios_fondos_cerrado;

with meses as (
  select id, arrastra_saldo,
    lag(id) over (partition by usuario_id order by periodo) as anterior_id
  from public.periodos_mes
),
destino as (
  select distinct on (fm.periodo_id)
    fm.id, m.anterior_id, fm.monto_presupuestado - fp.monto_sugerido as de_mas
  from public.fondos_mensuales fm
  join meses m on m.id = fm.periodo_id
  join public.fondos_plantilla fp on fp.id = fm.plantilla_id
  where fm.tipo in ('ahorro', 'inversion')
    and m.arrastra_saldo and m.anterior_id is not null
  order by fm.periodo_id, fm.prioridad, fm.nombre
)
update public.fondos_mensuales fm
set ahorro_arrastrado = least(d.de_mas, public.fn_saldo_en_metas(d.anterior_id))
from destino d
where fm.id = d.id and d.de_mas > 0;

alter table public.fondos_mensuales enable trigger tr_bloquear_cambios_fondos_cerrado;
