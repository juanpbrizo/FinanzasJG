-- =============================================================================
-- app-finanzas :: Resumen del mes: la plata que viene de los meses anteriores
-- =============================================================================
-- El saldo arrastrado se calculaba una sola vez, al armar el mes, como
-- "presupuestado - gastado" del mes anterior. Eso tenia dos problemas:
--   * si el mes se armaba antes de que terminara el anterior, los gastos que se
--     cargaban despues no lo bajaban y "sin asignar" quedaba inflado;
--   * usaba el presupuesto y no los ingresos, asi que podia arrastrar plata que
--     nunca entro, o perder la que habia quedado sin asignar.
--
-- Ahora la vista lo calcula en el momento:
--   arrastre = arrastre del mes anterior + sus ingresos - sus gastos
-- Si un mes termina en rojo, el siguiente arranca en cero (igual que antes).

-- `false` solo si el mes se armo pidiendo no traer el saldo anterior.
alter table public.periodos_mes
  add column if not exists arrastra_saldo boolean not null default true;

comment on column public.periodos_mes.arrastra_saldo is
  'Si el mes suma lo que quedo de los meses anteriores.';
comment on column public.periodos_mes.saldo_arrastrado is
  'En desuso: el saldo arrastrado lo calcula v_resumen_periodo.';

create or replace view public.v_resumen_periodo
with (security_invoker = true) as
with totales as (
  select
    pm.id as periodo_id,
    pm.usuario_id,
    pm.periodo,
    coalesce(i.total_ingresos, 0)      as total_ingresos,
    coalesce(f.total_presupuestado, 0) as total_presupuestado,
    coalesce(g.total_gastado, 0)       as total_gastado,
    -- Un mes que no arrastra saldo empieza una cadena nueva.
    count(*) filter (where not pm.arrastra_saldo)
      over (partition by pm.usuario_id order by pm.periodo) as cadena
  from public.periodos_mes pm
  left join (
    select periodo_id, sum(monto) as total_ingresos
    from public.ingresos
    group by periodo_id
  ) i on i.periodo_id = pm.id
  left join (
    select periodo_id, sum(monto_presupuestado) as total_presupuestado
    from public.fondos_mensuales
    group by periodo_id
  ) f on f.periodo_id = pm.id
  left join (
    select fm.periodo_id, sum(mov.monto) as total_gastado
    from public.movimientos mov
    join public.categorias_mensuales cm on cm.id = mov.categoria_mensual_id
    join public.fondos_mensuales fm on fm.id = cm.fondo_mensual_id
    group by fm.periodo_id
  ) g on g.periodo_id = pm.id
),
acumulado as (
  select
    t.*,
    sum(t.total_ingresos - t.total_gastado)
      over (partition by t.usuario_id, t.cadena order by t.periodo) as neto
  from totales t
),
-- Saldo al final de cada mes sin bajar de cero: el neto acumulado menos su
-- minimo hasta ahi (cuando ese minimo es negativo).
saldos as (
  select
    a.*,
    a.neto - least(0, min(a.neto)
      over (partition by a.usuario_id, a.cadena order by a.periodo)) as saldo_final
  from acumulado a
),
arrastres as (
  select
    s.*,
    coalesce(lag(s.saldo_final) over w, 0)::numeric(14, 2) as arrastre,
    lag(s.periodo) over w as arrastre_desde
  from saldos s
  window w as (partition by s.usuario_id, s.cadena order by s.periodo)
)
select
  periodo_id,
  usuario_id,
  periodo,
  total_ingresos,
  total_presupuestado,
  total_gastado,
  total_ingresos + arrastre - total_presupuestado as dinero_sin_asignar,
  arrastre as saldo_arrastrado,
  arrastre_desde
from arrastres;

comment on view public.v_resumen_periodo is
  'Resumen del mes. dinero_sin_asignar = ingresos + saldo arrastrado - presupuestado. El saldo arrastrado es lo que quedo (ingresos - gastos) de los meses anteriores, calculado en el momento.';

grant select on public.v_resumen_periodo to authenticated;

-- -----------------------------------------------------------------------------
-- Armar el mes: igual que antes, pero sin congelar el saldo arrastrado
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
    update public.fondos_mensuales
    set monto_presupuestado = monto_presupuestado + v_sobrante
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
