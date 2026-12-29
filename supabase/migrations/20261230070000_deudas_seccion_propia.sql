-- =============================================================================
-- app-finanzas :: Las deudas son una seccion propia, sin fondo
-- =============================================================================
-- Una deuda solo se crea y se abona: ya no se liga a un fondo que le separa plata.
-- Los fondos de deuda que ya existian se pasan con convertir_fondos_deuda, cuando
-- la persona confirma cuanto debe. Esta migracion no cambia ningun mes, salvo en
-- bases donde se hubiera cargado una deuda ligada a un fondo.

-- 1. Fondos por pasar ---------------------------------------------------------------
create function public.fondos_deuda_por_convertir()
returns table (plantilla_id uuid, nombre text, sin_gastar numeric, cargos text[])
language sql stable security invoker set search_path = '' as $$
  select
    fp.id, fp.nombre,
    -- Lo que vuelve a quedar sin asignar, en el ultimo mes armado.
    coalesce((
      select fm.monto_presupuestado - coalesce((
        select sum(m.monto) from public.movimientos m
        join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
        where cm.fondo_mensual_id = fm.id), 0)
      from public.fondos_mensuales fm
      join public.periodos_mes pm on pm.id = fm.periodo_id
      where fm.plantilla_id = fp.id and pm.periodo = (
        select max(u.periodo) from public.periodos_mes u where u.usuario_id = fp.usuario_id)
      limit 1
    ), 0),
    -- Cobros que caen en este fondo: al pasarlo se quedarian sin categoria.
    array(
      select s.nombre from public.suscripciones s
      join public.categorias_plantilla cp on cp.id = s.categoria_plantilla_id
      where cp.fondo_plantilla_id = fp.id and s.activa
      union all
      select s.nombre from public.servicios_fijos s
      join public.categorias_plantilla cp on cp.id = s.categoria_plantilla_id
      where cp.fondo_plantilla_id = fp.id and s.activo and s.archivado_at is null
      union all
      select e.descripcion from public.v_estado_compra_cuotas e
      join public.compras_cuotas cc on cc.id = e.compra_cuota_id
      join public.categorias_plantilla cp on cp.id = cc.categoria_plantilla_id
      where cp.fondo_plantilla_id = fp.id and e.cuotas_pendientes > 0
    )
  from public.fondos_plantilla fp
  where fp.usuario_id = (select auth.uid()) and fp.activo and fp.tipo = 'deuda'
  order by fp.prioridad, fp.nombre;
$$;
comment on function public.fondos_deuda_por_convertir() is
  'Fondos de deuda que todavia no se pasaron a la seccion Deudas.';

-- 2. El fondo deja de usarse: en ese mes queda en lo que ya se gasto ------------------
create function public.fn_soltar_fondo(p_plantilla_id uuid, p_periodo_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.fondos_mensuales fm
  set monto_presupuestado = coalesce((
        select sum(m.monto) from public.movimientos m
        join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
        where cm.fondo_mensual_id = fm.id), 0),
      convertido = true
  where fm.plantilla_id = p_plantilla_id and fm.periodo_id = p_periodo_id;
  update public.fondos_plantilla set activo = false where id = p_plantilla_id;
end
$$;

-- 3. Pasarlos --------------------------------------------------------------------------
-- p_deudas: [{"nombre", "moneda", "monto", "fondos": [plantilla_id, ...]}, ...]. Cada
-- fondo va en una sola deuda; una deuda puede unir varios. Con monto 0 el fondo se
-- suelta sin crear una deuda (ya esta paga o ya se cargo). Con p_simular se hace todo
-- y se deshace. Solo cambia el ultimo mes armado.
create function public.convertir_fondos_deuda(p_deudas jsonb, p_simular boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo public.periodos_mes%rowtype;
  v_antes numeric;
  v_fondo record;
  v_deuda jsonb;
  v_resultado jsonb;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  select * into v_periodo from public.periodos_mes
  where usuario_id = v_usuario_id
  order by periodo desc limit 1
  for update;
  if v_periodo.estado = 'cerrado' then
    raise exception 'Tu último mes está cerrado. Armá el mes siguiente y volvé a intentar.';
  end if;

  if not exists (select 1 from public.fondos_deuda_por_convertir()) then
    raise exception 'No hay fondos de deuda para pasar.';
  end if;
  if exists (
    select 1 from public.fondos_deuda_por_convertir() c
    full join (
      select f.id::uuid as id, count(*) as veces
      from jsonb_array_elements(p_deudas) d, jsonb_array_elements_text(d -> 'fondos') f(id)
      group by 1
    ) x on x.id = c.plantilla_id
    where c.plantilla_id is null or x.veces is distinct from 1
  ) or exists (
    select 1 from jsonb_array_elements(p_deudas) d
    where (d ->> 'monto') is null or (d ->> 'monto')::numeric < 0
  ) then
    raise exception 'Revisá cuánto debés de cada fondo.';
  end if;
  for v_fondo in
    select * from public.fondos_deuda_por_convertir() where cardinality(cargos) > 0 limit 1
  loop
    raise exception '% se cobra de %. Cambiale la categoría antes de pasar el fondo.',
      v_fondo.cargos[1], v_fondo.nombre;
  end loop;

  begin
    select dinero_sin_asignar into v_antes
    from public.v_resumen_periodo where periodo_id = v_periodo.id;

    for v_deuda in select d from jsonb_array_elements(p_deudas) d
    loop
      if round((v_deuda ->> 'monto')::numeric, 2) > 0 then
        if coalesce(trim(v_deuda ->> 'nombre'), '') = '' then
          raise exception 'Falta el nombre de la deuda.';
        end if;
        if exists (
          select 1 from public.deudas where usuario_id = v_usuario_id
            and archivado_at is null
            and lower(trim(nombre)) = lower(trim(v_deuda ->> 'nombre'))
        ) then
          raise exception 'Ya tenés una deuda que se llama %. Poné otro nombre, o 0 si es la misma.',
            trim(v_deuda ->> 'nombre');
        end if;
        insert into public.deudas (usuario_id, nombre, moneda, monto_inicial)
        values (v_usuario_id, trim(v_deuda ->> 'nombre'), coalesce(v_deuda ->> 'moneda', 'ARS'),
                round((v_deuda ->> 'monto')::numeric, 2));
      end if;
      perform public.fn_soltar_fondo(f.id::uuid, v_periodo.id)
      from jsonb_array_elements_text(v_deuda -> 'fondos') f(id);
    end loop;

    select jsonb_build_object(
      'periodo', v_periodo.periodo,
      'sin_asignar_antes', coalesce(v_antes, 0),
      'sin_asignar_despues', coalesce((
        select dinero_sin_asignar from public.v_resumen_periodo
        where periodo_id = v_periodo.id), 0))
    into v_resultado;

    if p_simular then
      raise exception using errcode = 'SIMUL';
    end if;
  exception when sqlstate 'SIMUL' then
    null; -- Se deshizo todo lo del bloque; v_resultado conserva los numeros.
  end;

  return v_resultado;
end
$$;
comment on function public.convertir_fondos_deuda(jsonb, boolean) is
  'Pasa los fondos de deuda a la seccion Deudas con lo que la persona dice que debe. Lo no gastado queda sin asignar. No toca los meses anteriores.';

revoke execute on function
  public.fondos_deuda_por_convertir(),
  public.convertir_fondos_deuda(jsonb, boolean)
from public, anon;
grant execute on function
  public.fondos_deuda_por_convertir(),
  public.convertir_fondos_deuda(jsonb, boolean)
to authenticated;
revoke execute on function public.fn_soltar_fondo(uuid, uuid) from public, anon, authenticated;

-- 4. Deudas que se cargaron ligadas a un fondo -----------------------------------------
-- Ya dicen cuanto se debe: su fondo se suelta. Si tiene cobros o el ultimo mes esta
-- cerrado, el fondo queda para pasarlo desde la seccion.
do $$
declare
  v_fila record;
begin
  for v_fila in
    select fp.id as plantilla_id, pm.id as periodo_id
    from public.deudas d
    join public.fondos_plantilla fp on fp.id = d.fondo_plantilla_id
    join lateral (
      select * from public.periodos_mes p
      where p.usuario_id = d.usuario_id order by p.periodo desc limit 1
    ) pm on pm.estado <> 'cerrado'
    where d.archivado_at is null and fp.activo and fp.tipo = 'deuda'
      and not exists (
        select 1 from public.categorias_plantilla cp
        where cp.fondo_plantilla_id = fp.id and (
          exists (select 1 from public.suscripciones s
                  where s.categoria_plantilla_id = cp.id and s.activa)
          or exists (select 1 from public.servicios_fijos s
                     where s.categoria_plantilla_id = cp.id and s.activo and s.archivado_at is null)
          or exists (select 1 from public.compras_cuotas cc
                     where cc.categoria_plantilla_id = cp.id)))
  loop
    perform public.fn_soltar_fondo(v_fila.plantilla_id, v_fila.periodo_id);
  end loop;
end
$$;

-- 5. La deuda ya no tiene fondo --------------------------------------------------------
drop view public.v_deudas;
drop policy "deudas propias" on public.deudas;
alter table public.deudas drop column fondo_plantilla_id;
create policy "deudas propias" on public.deudas
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

create view public.v_deudas
with (security_invoker = true) as
select
  d.id,
  d.usuario_id,
  d.nombre,
  d.moneda,
  d.monto_inicial,
  d.archivado_at,
  d.created_at,
  coalesce(p.pagado, 0) as pagado,
  d.monto_inicial + coalesce(c.corregido, 0) - coalesce(p.pagado, 0) as saldo
from public.deudas d
left join (
  select deuda_id, sum(coalesce(monto_original, monto)) as pagado
  from public.plata_apartada
  where deuda_id is not null
  group by deuda_id
) p on p.deuda_id = d.id
left join (
  select deuda_id, sum(monto) as corregido
  from public.correcciones_deuda
  group by deuda_id
) c on c.deuda_id = d.id;

comment on view public.v_deudas is 'Deudas con lo pagado y lo que falta, en la moneda de cada una.';
revoke all on public.v_deudas from anon, authenticated;
grant select on public.v_deudas to authenticated;
