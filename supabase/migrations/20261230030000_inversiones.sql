-- =============================================================================
-- app-finanzas :: Inversiones
-- =============================================================================
-- Una inversion guarda su moneda, la TNA que se espera y cada cuanto se suma el
-- interes. Los aportes y retiros usan `plata_apartada`, igual que los frascos:
-- al invertir la plata deja de estar disponible y al retirar vuelve. Los ajustes
-- dicen cuanto vale hoy; con ellos la app calcula cuanto rindio de verdad.
--
-- No redefine v_resumen_periodo, v_analytics_anual ni inicializar_periodo.
-- No convierte nada sola: los fondos de inversion siguen andando hasta que la
-- persona confirma los saldos (convertir_fondos_inversion).
-- Requiere 20261229100000 (plata_apartada y frascos).

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
create table public.inversiones (
  id                   uuid primary key default gen_random_uuid(),
  usuario_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre               text not null check (length(trim(nombre)) > 0),
  moneda               text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  tna_estimada         numeric(7, 2) not null check (tna_estimada between 0 and 1000),
  capitalizacion_meses smallint not null default 6 check (capitalizacion_meses in (1, 3, 6, 12)),
  capital_inicial      numeric(14, 2) not null default 0 check (capital_inicial >= 0),
  fecha_inicio         date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  aporte_automatico    numeric(14, 2) check (aporte_automatico > 0),
  archivado_at         timestamptz,
  created_at           timestamptz not null default now()
);

create unique index inversiones_usuario_nombre_uq
  on public.inversiones (usuario_id, lower(trim(nombre))) where archivado_at is null;

comment on column public.inversiones.tna_estimada is 'Tasa nominal anual esperada, en porcentaje.';
comment on column public.inversiones.capitalizacion_meses is 'Cada cuantos meses se suma el interes al capital.';
comment on column public.inversiones.capital_inicial is
  'Plata que ya estaba invertida a la fecha_inicio: no se descuenta de ningun mes.';
comment on column public.inversiones.aporte_automatico is
  'Cuanto se invierte solo al armar cada mes, en la moneda de la inversion. NULL = manual.';

-- Cuanto valia la inversion un dia. Desde ahi se suman los aportes posteriores.
create table public.ajustes_inversion (
  id           uuid primary key default gen_random_uuid(),
  usuario_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  inversion_id uuid not null references public.inversiones (id) on delete cascade,
  capital      numeric(14, 2) not null check (capital >= 0),
  fecha        date not null,
  nota         text,
  created_at   timestamptz not null default clock_timestamp()
);
create index ajustes_inversion_idx on public.ajustes_inversion (inversion_id, fecha desc, created_at desc);

-- Mismo criterio que aportes_pendientes de los frascos.
create table public.aportes_pendientes_inversion (
  inversion_id uuid not null references public.inversiones (id) on delete cascade,
  periodo_id   uuid not null references public.periodos_mes (id) on delete cascade,
  monto        numeric(14, 2) not null check (monto > 0),
  motivo       text not null check (motivo in ('sin_plata', 'sin_cotizacion')),
  created_at   timestamptz not null default now(),
  primary key (inversion_id, periodo_id)
);
create index aportes_pendientes_inversion_periodo_idx on public.aportes_pendientes_inversion (periodo_id);

alter table public.plata_apartada
  alter column frasco_id drop not null,
  add column inversion_id uuid references public.inversiones (id) on delete cascade,
  add constraint plata_apartada_inversion_chk check (inversion_id is null or frasco_id is null);
create index plata_apartada_inversion_idx on public.plata_apartada (inversion_id, fecha desc)
  where inversion_id is not null;

alter table public.inversiones enable row level security;
alter table public.ajustes_inversion enable row level security;
alter table public.aportes_pendientes_inversion enable row level security;

create policy "inversiones propias" on public.inversiones
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
create policy "ajustes_inversion propios" on public.ajustes_inversion
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "aportes_pendientes_inversion propios" on public.aportes_pendientes_inversion
  for all to authenticated using (public.es_periodo_propio(periodo_id));

revoke all on public.inversiones, public.ajustes_inversion, public.aportes_pendientes_inversion
  from anon, authenticated;
grant select on public.inversiones, public.ajustes_inversion to authenticated;
grant insert (nombre, moneda, tna_estimada, capitalizacion_meses, capital_inicial, fecha_inicio,
              aporte_automatico),
      update (nombre, tna_estimada, capitalizacion_meses, aporte_automatico)
  on public.inversiones to authenticated;
grant select, delete on public.aportes_pendientes_inversion to authenticated;

-- Capital de hoy: el ultimo ajuste (o el capital inicial) mas lo que entro y
-- salio despues. Un aporte del mismo dia cuenta si se cargo despues del ajuste.
create view public.v_inversiones
with (security_invoker = true) as
select
  i.*,
  coalesce(a.capital, i.capital_inicial) + coalesce(p.despues, 0) as capital,
  coalesce(p.movimientos, 0) as movimientos,
  a.fecha as fecha_ajuste
from public.inversiones i
left join lateral (
  select x.capital, x.fecha, x.created_at from public.ajustes_inversion x
  where x.inversion_id = i.id
  order by x.fecha desc, x.created_at desc limit 1
) a on true
left join lateral (
  select count(*) as movimientos,
    sum(coalesce(pa.monto_original, pa.monto))
      filter (where a.fecha is null or (pa.fecha, pa.created_at) > (a.fecha, a.created_at)) as despues
  from public.plata_apartada pa
  where pa.inversion_id = i.id
) p on true;

comment on view public.v_inversiones is 'Inversiones con su capital de hoy, en la moneda de cada una.';
revoke all on public.v_inversiones from anon, authenticated;
grant select on public.v_inversiones to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Aportes automaticos: primero los frascos, despues las inversiones
-- -----------------------------------------------------------------------------
create function public.fn_hoy_argentina()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date;
$$;

create function public.fn_aportes_inversiones(p_periodo_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
  v_inversion public.inversiones%rowtype;
  v_pesos numeric;
  v_cotizacion numeric;
  v_tipo text;
begin
  select * into v_periodo from public.periodos_mes where id = p_periodo_id;

  select c.valor, c.tipo into v_cotizacion, v_tipo
  from public.cotizaciones_usuario c
  where c.usuario_id = v_periodo.usuario_id and c.tipo in ('mep', 'oficial')
    and c.actualizado_en > now() - interval '3 days'
  order by (c.tipo = 'mep') desc
  limit 1;

  for v_inversion in
    select * from public.inversiones
    where usuario_id = v_periodo.usuario_id
      and archivado_at is null and aporte_automatico is not null
    order by created_at, nombre
  loop
    v_pesos := case when v_inversion.moneda = 'USD'
                    then round(v_inversion.aporte_automatico * v_cotizacion, 2)
                    else v_inversion.aporte_automatico end;

    if v_pesos is null or v_pesos > public.fn_sin_asignar(p_periodo_id) then
      insert into public.aportes_pendientes_inversion (inversion_id, periodo_id, monto, motivo)
      values (v_inversion.id, p_periodo_id, v_inversion.aporte_automatico,
              case when v_pesos is null then 'sin_cotizacion' else 'sin_plata' end)
      on conflict do nothing;
      continue;
    end if;

    -- La fecha es el dia real, aunque se arme otro mes: de ella depende la TNA.
    insert into public.plata_apartada
      (usuario_id, periodo_id, inversion_id, monto, moneda, monto_original, cotizacion,
       tipo_cotizacion, origen, fecha, created_at)
    values
      (v_periodo.usuario_id, p_periodo_id, v_inversion.id, v_pesos, v_inversion.moneda,
       case when v_inversion.moneda = 'USD' then v_inversion.aporte_automatico end,
       case when v_inversion.moneda = 'USD' then v_cotizacion end,
       case when v_inversion.moneda = 'USD' then v_tipo end,
       'automatico', public.fn_hoy_argentina(), clock_timestamp());
  end loop;
end
$$;

-- inicializar_periodo y configurar_inicio siguen llamando al mismo nombre.
alter function public.fn_aportes_automaticos(uuid) rename to fn_aportes_frascos;
create function public.fn_aportes_automaticos(p_periodo_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.fn_aportes_frascos(p_periodo_id);
  perform public.fn_aportes_inversiones(p_periodo_id);
end
$$;

revoke execute on function
  public.fn_hoy_argentina(),
  public.fn_aportes_inversiones(uuid),
  public.fn_aportes_automaticos(uuid)
from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Invertir, retirar, ajustar, deshacer y cerrar
-- -----------------------------------------------------------------------------
create function public.mover_plata_inversion(
  p_inversion_id uuid,
  p_periodo_id uuid,
  p_monto numeric,
  p_fondo_id uuid default null,
  p_cotizacion numeric default null,
  p_tipo_cotizacion text default null,
  p_nota text default null,
  p_fecha date default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
  v_inversion record;
  v_monto numeric := round(p_monto, 2);
  v_pesos numeric;
  v_fecha date := coalesce(p_fecha, public.fn_hoy_argentina());
  v_id uuid;
begin
  if v_monto is null or v_monto = 0 then
    raise exception 'El monto debe ser mayor a 0.';
  end if;
  v_periodo := public.fn_abrir_periodo_propio(p_periodo_id);

  perform 1 from public.inversiones
  where id = p_inversion_id and usuario_id = v_periodo.usuario_id and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró la inversión.';
  end if;
  select * into v_inversion from public.v_inversiones where id = p_inversion_id;

  if v_fecha > public.fn_hoy_argentina() + 1 then
    raise exception 'La fecha no puede ser futura.';
  end if;
  -- Ese ajuste ya contaba con la plata: sumarla otra vez no moveria el capital.
  if v_fecha < v_inversion.fecha_ajuste then
    raise exception 'El % ajustaste el capital: la fecha no puede ser anterior.',
      to_char(v_inversion.fecha_ajuste, 'DD/MM/YYYY');
  end if;
  if v_inversion.capital_inicial > 0 and v_fecha < v_inversion.fecha_inicio then
    raise exception 'La inversión empezó el %: la fecha no puede ser anterior.',
      to_char(v_inversion.fecha_inicio, 'DD/MM/YYYY');
  end if;

  if v_inversion.moneda = 'USD' then
    if p_cotizacion is null or p_cotizacion <= 0 then
      raise exception 'Falta la cotización del dólar.';
    end if;
    v_pesos := round(v_monto * round(p_cotizacion, 4), 2);
  else
    v_pesos := v_monto;
  end if;

  if v_monto > 0 then
    perform public.fn_tomar_plata(p_periodo_id, p_fondo_id, v_pesos);
  elsif v_inversion.capital + v_monto < 0 then
    raise exception 'En % no hay tanta plata.', v_inversion.nombre;
  end if;

  insert into public.plata_apartada
    (usuario_id, periodo_id, inversion_id, fondo_origen_id, monto, moneda, monto_original,
     cotizacion, tipo_cotizacion, nota, fecha, created_at)
  values
    (v_periodo.usuario_id, p_periodo_id, p_inversion_id,
     case when v_monto > 0 then p_fondo_id end, v_pesos, v_inversion.moneda,
     case when v_inversion.moneda = 'USD' then v_monto end,
     case when v_inversion.moneda = 'USD' then round(p_cotizacion, 4) end,
     case when v_inversion.moneda = 'USD' then coalesce(p_tipo_cotizacion, 'manual') end,
     nullif(trim(p_nota), ''), v_fecha, clock_timestamp())
  returning id into v_id;

  if v_monto > 0 then
    delete from public.aportes_pendientes_inversion
    where inversion_id = p_inversion_id and periodo_id = p_periodo_id;
  end if;
  return v_id;
end
$$;

comment on function public.mover_plata_inversion(uuid, uuid, numeric, uuid, numeric, text, text, date) is
  'Invierte (monto > 0) o retira (monto < 0). El monto va en la moneda de la inversion.';

create function public.borrar_movimiento_inversion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_mov public.plata_apartada%rowtype;
begin
  select * into v_mov from public.plata_apartada
  where id = p_id and usuario_id = (select auth.uid()) and inversion_id is not null;
  if not found then
    raise exception 'No se encontró el movimiento.';
  end if;
  perform public.fn_abrir_periodo_propio(v_mov.periodo_id);
  if v_mov.origen = 'conversion' then
    raise exception 'Es lo que ya tenías invertido. Si querés usarlo, retiralo de la inversión.';
  end if;

  perform 1 from public.inversiones where id = v_mov.inversion_id for update;
  if exists (
    select 1 from public.ajustes_inversion a
    where a.inversion_id = v_mov.inversion_id
      and (a.fecha, a.created_at) > (v_mov.fecha, v_mov.created_at)
  ) then
    raise exception 'Ajustaste el capital después de este movimiento: borrá primero ese ajuste.';
  end if;
  if v_mov.monto < 0 and public.fn_sin_asignar(v_mov.periodo_id) < -v_mov.monto then
    raise exception 'Esa plata ya no está sin asignar: no se puede devolver a la inversión.';
  end if;

  delete from public.plata_apartada where id = p_id;
  if (select capital from public.v_inversiones where id = v_mov.inversion_id) < 0 then
    raise exception 'Ya retiraste parte de esa plata: borrá primero ese retiro.';
  end if;
  if v_mov.monto > 0 and v_mov.fondo_origen_id is not null then
    update public.fondos_mensuales
    set monto_presupuestado = monto_presupuestado + v_mov.monto
    where id = v_mov.fondo_origen_id;
  end if;
end
$$;

create function public.ajustar_inversion(
  p_inversion_id uuid,
  p_capital numeric,
  p_fecha date default null,
  p_nota text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inversion record;
  v_fecha date := coalesce(p_fecha, public.fn_hoy_argentina());
  v_id uuid;
begin
  if p_capital is null or p_capital < 0 then
    raise exception 'Escribí cuánto tenés hoy.';
  end if;
  perform 1 from public.inversiones
  where id = p_inversion_id and usuario_id = (select auth.uid()) and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró la inversión.';
  end if;
  select * into v_inversion from public.v_inversiones where id = p_inversion_id;

  if v_fecha > public.fn_hoy_argentina() + 1 then
    raise exception 'La fecha no puede ser futura.';
  end if;
  if v_fecha < v_inversion.fecha_ajuste then
    raise exception 'Ya hay un ajuste del %: la fecha no puede ser anterior.',
      to_char(v_inversion.fecha_ajuste, 'DD/MM/YYYY');
  end if;
  if v_inversion.capital_inicial > 0 and v_fecha < v_inversion.fecha_inicio then
    raise exception 'La inversión empezó el %: la fecha no puede ser anterior.',
      to_char(v_inversion.fecha_inicio, 'DD/MM/YYYY');
  end if;

  insert into public.ajustes_inversion (usuario_id, inversion_id, capital, fecha, nota)
  values ((select auth.uid()), p_inversion_id, round(p_capital, 2), v_fecha, nullif(trim(p_nota), ''))
  returning id into v_id;
  if (select capital from public.v_inversiones where id = p_inversion_id) < 0 then
    raise exception 'Después de esa fecha retiraste más que eso: revisá el monto.';
  end if;
  return v_id;
end
$$;

comment on function public.ajustar_inversion(uuid, numeric, date, text) is
  'Anota cuanto valia la inversion al final de un dia. No mueve plata del mes.';

create function public.borrar_ajuste_inversion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inversion_id uuid;
begin
  select a.inversion_id into v_inversion_id
  from public.ajustes_inversion a
  where a.id = p_id and a.usuario_id = (select auth.uid());
  if not found then
    raise exception 'No se encontró el ajuste.';
  end if;
  perform 1 from public.inversiones where id = v_inversion_id for update;
  delete from public.ajustes_inversion where id = p_id;
  if (select capital from public.v_inversiones where id = v_inversion_id) < 0 then
    raise exception 'Después de ese ajuste retiraste plata que contaba con él: no se puede borrar.';
  end if;
end
$$;

create function public.eliminar_inversion(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inversion record;
begin
  perform 1 from public.inversiones
  where id = p_id and usuario_id = (select auth.uid()) for update;
  if not found then
    raise exception 'No se encontró la inversión.';
  end if;
  select * into v_inversion from public.v_inversiones where id = p_id;
  if v_inversion.movimientos = 0 then
    delete from public.inversiones where id = p_id;
  elsif v_inversion.capital <> 0 then
    raise exception 'La inversión todavía tiene plata: retirala antes de borrarla, o ajustala a 0 si la perdiste.';
  else
    -- Los meses anteriores siguen necesitando sus movimientos.
    update public.inversiones set archivado_at = now(), aporte_automatico = null where id = p_id;
    delete from public.aportes_pendientes_inversion where inversion_id = p_id;
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- 4. Convertir los fondos de inversion
-- -----------------------------------------------------------------------------
create function public.fondos_inversion_por_convertir()
returns table (
  plantilla_id uuid, nombre text, saldo numeric, aporte numeric, cargos text[]
) language sql stable security invoker set search_path = '' as $$
  select
    m.plantilla_id, m.nombre, greatest(m.acumulado, 0), nullif(m.monto_sugerido, 0),
    array(
      select s.nombre from public.suscripciones s
      join public.categorias_plantilla cp on cp.id = s.categoria_plantilla_id
      where cp.fondo_plantilla_id = m.plantilla_id and s.activa
      union all
      select e.descripcion from public.v_estado_compra_cuotas e
      join public.compras_cuotas cc on cc.id = e.compra_cuota_id
      join public.categorias_plantilla cp on cp.id = cc.categoria_plantilla_id
      where cp.fondo_plantilla_id = m.plantilla_id and e.cuotas_pendientes > 0
    )
  from public.v_metas_ahorro m
  join public.fondos_plantilla fp on fp.id = m.plantilla_id
  where m.tipo = 'inversion'
    and fp.usuario_id = (select auth.uid())
  order by fp.prioridad, fp.nombre;
$$;

-- p_fondos: [{"plantilla_id", "saldo", "tna", "capitalizacion", "aporte"}, ...],
-- uno por cada fondo de inversion. Mismo criterio que convertir_fondos_ahorro:
-- todo pasa en el ultimo mes armado, los anteriores no se tocan y con p_simular
-- se devuelven los numeros sin guardar nada. La TNA real se mide desde hoy.
create function public.convertir_fondos_inversion(p_fondos jsonb, p_simular boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo public.periodos_mes%rowtype;
  v_hay numeric := 0;
  v_antes numeric := 0;
  v_sin_asignar_antes numeric := 0;
  v_fondo record;
  v_inversion_id uuid;
  v_apartar numeric;
  v_del_mes numeric;
  v_detalle jsonb := '[]'::jsonb;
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
  -- Un fondo de inversion viejo puede tener tambien plata de los de ahorro: esa
  -- conversion los separa.
  if exists (select 1 from public.fondos_por_convertir()) then
    raise exception 'Primero pasá tus fondos de ahorro a frascos.';
  end if;
  if not exists (select 1 from public.fondos_inversion_por_convertir()) then
    raise exception 'No hay fondos de inversión para convertir.';
  end if;
  if exists (
    select 1 from public.fondos_inversion_por_convertir() c
    full join jsonb_array_elements(p_fondos) f on (f ->> 'plantilla_id')::uuid = c.plantilla_id
    where c.plantilla_id is null or f is null
       or (f ->> 'saldo') is null or (f ->> 'saldo')::numeric < 0
  ) then
    raise exception 'Revisá el saldo de cada fondo de inversión.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_fondos) f where (f ->> 'tna') is null) then
    raise exception 'Falta la TNA estimada.';
  end if;
  for v_fondo in select * from public.fondos_inversion_por_convertir() where cardinality(cargos) > 0 limit 1
  loop
    raise exception '% se cobra de %. Cambiale la categoría antes de convertir el fondo.',
      v_fondo.cargos[1], v_fondo.nombre;
  end loop;

  begin
    select total_ingresos + saldo_arrastrado - total_apartado, dinero_sin_asignar
      into v_antes, v_sin_asignar_antes
    from public.v_resumen_periodo where periodo_id = v_periodo.id;

    create temporary table tmp_convertir_inv on commit drop as
    select
      fp.id as plantilla_id, fp.nombre, fp.prioridad, fp.meta_inicial,
      fm.id as fondo_id,
      coalesce(fm.monto_presupuestado, 0) as presupuesto,
      coalesce(fm.ahorro_arrastrado, 0) as arrastrado,
      coalesce((
        select sum(m.monto) from public.movimientos m
        join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
        where cm.fondo_mensual_id = fm.id
      ), 0) as gastado,
      coalesce(public.fn_ahorrado_antes(fp.id, v_periodo.periodo), 0) as antes,
      round((f ->> 'saldo')::numeric, 2) as saldo,
      (f ->> 'tna')::numeric as tna,
      coalesce((f ->> 'capitalizacion')::smallint, 6::smallint) as capitalizacion,
      nullif((f ->> 'aporte')::numeric, 0) as aporte
    from public.fondos_plantilla fp
    join jsonb_array_elements(p_fondos) f on (f ->> 'plantilla_id')::uuid = fp.id
    left join public.fondos_mensuales fm
      on fm.plantilla_id = fp.id and fm.periodo_id = v_periodo.id
    where fp.usuario_id = v_usuario_id;

    -- La plata del mes que no esta comprometida en otros fondos.
    select greatest(0, coalesce(v_sin_asignar_antes, 0) + coalesce(sum(presupuesto - gastado), 0))
    into v_hay from tmp_convertir_inv where fondo_id is not null;

    for v_fondo in select * from tmp_convertir_inv order by prioridad, nombre
    loop
      v_del_mes := v_fondo.presupuesto - v_fondo.arrastrado - v_fondo.gastado;
      v_apartar := greatest(0, least(
        v_fondo.antes + v_del_mes, v_fondo.saldo - v_fondo.meta_inicial, v_hay));
      v_hay := v_hay - v_apartar;
      v_del_mes := greatest(0, least(v_del_mes, v_apartar));

      if exists (
        select 1 from public.inversiones where usuario_id = v_usuario_id
          and archivado_at is null and lower(trim(nombre)) = lower(trim(v_fondo.nombre))
      ) then
        raise exception 'Ya tenés una inversión que se llama %. Cambiale el nombre a una de las dos.',
          v_fondo.nombre;
      end if;
      insert into public.inversiones
        (usuario_id, nombre, tna_estimada, capitalizacion_meses, capital_inicial, fecha_inicio,
         aporte_automatico)
      values (v_usuario_id, trim(v_fondo.nombre), v_fondo.tna, v_fondo.capitalizacion,
              v_fondo.saldo - v_apartar, public.fn_hoy_argentina(), v_fondo.aporte)
      returning id into v_inversion_id;

      insert into public.plata_apartada
        (usuario_id, periodo_id, inversion_id, monto, origen, nota, fecha)
      select v_usuario_id, v_periodo.id, v_inversion_id, x.monto, x.origen, x.nota,
             public.fn_hoy_argentina()
      from (values
        (v_apartar - v_del_mes, 'conversion', 'Lo que ya tenías en el fondo'),
        (v_del_mes, 'automatico', 'Aporte de este mes al fondo')
      ) x (monto, origen, nota)
      where x.monto > 0;

      update public.fondos_mensuales
      set monto_presupuestado = v_fondo.gastado, ahorro_arrastrado = v_fondo.gastado,
          convertido = true
      where id = v_fondo.fondo_id;
      update public.fondos_plantilla set activo = false where id = v_fondo.plantilla_id;

      v_detalle := v_detalle || jsonb_build_object(
        'plantilla_id', v_fondo.plantilla_id, 'nombre', v_fondo.nombre,
        'saldo', v_fondo.saldo, 'descontado', v_apartar);
    end loop;
    drop table tmp_convertir_inv;

    select jsonb_build_object(
      'periodo', v_periodo.periodo,
      'disponible_antes', coalesce(v_antes, 0),
      'disponible_despues', coalesce(max(total_ingresos + saldo_arrastrado - total_apartado), 0),
      'sin_asignar_antes', coalesce(v_sin_asignar_antes, 0),
      'sin_asignar_despues', coalesce(max(dinero_sin_asignar), 0),
      'fondos', v_detalle)
    into v_resultado
    from public.v_resumen_periodo where periodo_id = v_periodo.id;

    if p_simular then
      raise exception using errcode = 'SIMUL';
    end if;
  exception when sqlstate 'SIMUL' then
    null; -- Se deshizo todo lo del bloque; v_resultado conserva los numeros.
  end;

  return v_resultado;
end
$$;

comment on function public.convertir_fondos_inversion(jsonb, boolean) is
  'Pasa los fondos de inversion a inversiones con los saldos confirmados, en el ultimo mes armado. No toca los anteriores.';

revoke execute on function
  public.mover_plata_inversion(uuid, uuid, numeric, uuid, numeric, text, text, date),
  public.borrar_movimiento_inversion(uuid),
  public.ajustar_inversion(uuid, numeric, date, text),
  public.borrar_ajuste_inversion(uuid),
  public.eliminar_inversion(uuid),
  public.fondos_inversion_por_convertir(),
  public.convertir_fondos_inversion(jsonb, boolean)
from public, anon;
grant execute on function
  public.mover_plata_inversion(uuid, uuid, numeric, uuid, numeric, text, text, date),
  public.borrar_movimiento_inversion(uuid),
  public.ajustar_inversion(uuid, numeric, date, text),
  public.borrar_ajuste_inversion(uuid),
  public.eliminar_inversion(uuid),
  public.fondos_inversion_por_convertir(),
  public.convertir_fondos_inversion(jsonb, boolean)
to authenticated;
