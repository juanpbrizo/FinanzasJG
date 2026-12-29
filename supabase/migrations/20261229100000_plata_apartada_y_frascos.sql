-- =============================================================================
-- app-finanzas :: Frascos de ahorro y plata apartada
-- =============================================================================
-- Hasta ahora ahorrar era ponerle presupuesto a un fondo. Como eso no es un
-- gasto, la plata volvia a aparecer como disponible al mes siguiente.
--
-- Ahora la plata que se guarda en un frasco se APARTA: deja de estar disponible
-- en ese momento y vuelve si se saca. `plata_apartada` es el registro que usa el
-- resumen del mes; hoy lo usan los frascos y esta pensado para que despues lo
-- usen tambien las inversiones y los pagos de deudas (sumando su columna).
--
-- Esta migracion NO convierte nada sola: los fondos de ahorro siguen andando
-- hasta que la persona confirma los saldos (convertir_fondos_ahorro).
-- Requiere 20261229000000 (fondos_mensuales.ahorro_arrastrado).

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
create table public.frascos (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre            text not null check (length(trim(nombre)) > 0),
  moneda            text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  tope              numeric(14, 2) check (tope > 0),
  fecha_objetivo    date,
  saldo_inicial     numeric(14, 2) not null default 0 check (saldo_inicial >= 0),
  aporte_automatico numeric(14, 2) check (aporte_automatico > 0),
  archivado_at      timestamptz,
  created_at        timestamptz not null default now()
);

create unique index frascos_usuario_nombre_uq
  on public.frascos (usuario_id, lower(trim(nombre))) where archivado_at is null;

comment on table public.frascos is
  'Ahorro para un objetivo. No depende del mes ni admite gastos: se guarda y se saca plata.';
comment on column public.frascos.tope is 'Cuanto se quiere juntar, en la moneda del frasco. NULL = sin tope.';
comment on column public.frascos.saldo_inicial is
  'Plata que ya estaba ahorrada fuera de la app: no se descuenta de ningun mes.';
comment on column public.frascos.aporte_automatico is
  'Cuanto se guarda solo al armar cada mes, en la moneda del frasco. NULL = aporte manual.';

create table public.plata_apartada (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  periodo_id      uuid not null references public.periodos_mes (id) on delete cascade,
  frasco_id       uuid not null references public.frascos (id) on delete cascade,
  fondo_origen_id uuid references public.fondos_mensuales (id) on delete set null,
  monto           numeric(14, 2) not null check (monto <> 0),
  moneda          text not null default 'ARS',
  monto_original  numeric(14, 2),
  cotizacion      numeric(14, 4),
  tipo_cotizacion text,
  origen          text not null default 'manual'
                    check (origen in ('manual', 'automatico', 'conversion')),
  nota            text,
  fecha           date not null,
  created_at      timestamptz not null default now(),
  constraint plata_apartada_moneda_chk check (
    (moneda = 'ARS' and monto_original is null and cotizacion is null and tipo_cotizacion is null)
    or
    (moneda = 'USD' and sign(monto_original) = sign(monto) and cotizacion > 0
     and tipo_cotizacion in ('oficial', 'mep', 'tarjeta', 'blue', 'manual')
     and abs(monto - round(monto_original * cotizacion, 2)) <= 0.01)
  )
);

create index plata_apartada_periodo_idx on public.plata_apartada (periodo_id);
create index plata_apartada_frasco_idx on public.plata_apartada (frasco_id, fecha desc);
create index plata_apartada_fondo_idx on public.plata_apartada (fondo_origen_id);

comment on table public.plata_apartada is
  'Plata que sale de lo disponible del mes (monto > 0) o que vuelve (monto < 0). monto siempre en pesos.';
comment on column public.plata_apartada.fondo_origen_id is
  'Fondo del que salio. NULL = del dinero sin asignar.';

create table public.aportes_pendientes (
  frasco_id  uuid not null references public.frascos (id) on delete cascade,
  periodo_id uuid not null references public.periodos_mes (id) on delete cascade,
  monto      numeric(14, 2) not null check (monto > 0),
  motivo     text not null check (motivo in ('sin_plata', 'sin_cotizacion')),
  created_at timestamptz not null default now(),
  primary key (frasco_id, periodo_id)
);

create index aportes_pendientes_periodo_idx on public.aportes_pendientes (periodo_id);

comment on table public.aportes_pendientes is
  'Aportes automaticos que no se hicieron al armar el mes. Se borran al guardar en el frasco o al descartarlos.';

alter table public.frascos enable row level security;
alter table public.plata_apartada enable row level security;
alter table public.aportes_pendientes enable row level security;

create policy "frascos propios" on public.frascos
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

create policy "plata_apartada propia" on public.plata_apartada
  for select to authenticated
  using (usuario_id = (select auth.uid()));

create policy "aportes_pendientes propios" on public.aportes_pendientes
  for all to authenticated
  using (public.es_periodo_propio(periodo_id));

-- La plata solo se mueve con las funciones de abajo, que revisan los saldos.
revoke all on public.frascos, public.plata_apartada, public.aportes_pendientes
  from anon, authenticated;
grant select on public.frascos, public.plata_apartada to authenticated;
grant insert (nombre, moneda, tope, fecha_objetivo, saldo_inicial, aporte_automatico),
      update (nombre, tope, fecha_objetivo, aporte_automatico)
  on public.frascos to authenticated;
grant select, delete on public.aportes_pendientes to authenticated;

-- El fondo de ahorro que se convirtio queda en su mes, vacio, como historial.
alter table public.fondos_mensuales
  add column convertido boolean not null default false;
comment on column public.fondos_mensuales.convertido is
  'Era un fondo de ahorro y paso a ser un frasco: no recibe mas plata ni gastos.';

create view public.v_frascos
with (security_invoker = true) as
select
  f.*,
  f.saldo_inicial + coalesce(a.guardado, 0) as saldo,
  coalesce(a.movimientos, 0) as movimientos
from public.frascos f
left join (
  select frasco_id, sum(coalesce(monto_original, monto)) as guardado, count(*) as movimientos
  from public.plata_apartada
  group by frasco_id
) a on a.frasco_id = f.id;

comment on view public.v_frascos is 'Frascos con su saldo, en la moneda de cada uno.';
revoke all on public.v_frascos from anon, authenticated;
grant select on public.v_frascos to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Resumen del mes: lo apartado no esta disponible ni pasa al mes siguiente
-- -----------------------------------------------------------------------------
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
    coalesce(a.total_apartado, 0)      as total_apartado,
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
  left join (
    select periodo_id, sum(monto) as total_apartado
    from public.plata_apartada
    group by periodo_id
  ) a on a.periodo_id = pm.id
),
acumulado as (
  select
    t.*,
    sum(t.total_ingresos - t.total_gastado - t.total_apartado)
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
  total_ingresos + arrastre - total_apartado - total_presupuestado as dinero_sin_asignar,
  arrastre as saldo_arrastrado,
  arrastre_desde,
  total_apartado
from arrastres;

comment on view public.v_resumen_periodo is
  'Resumen del mes. dinero_sin_asignar = ingresos + saldo arrastrado - apartado - presupuestado. El saldo arrastrado es lo que quedo (ingresos - gastos - apartado) de los meses anteriores, calculado en el momento.';

-- Ahorro de cada mes: lo asignado a fondos de ahorro/inversion sin repetir lo que
-- venia del mes anterior, mas lo guardado en frascos.
create or replace view public.v_analytics_anual
with (security_invoker = true) as
select
  pm.periodo,
  pm.id                              as periodo_id,
  coalesce(i.total_ingresos, 0)      as total_ingresos,
  coalesce(f.total_presupuestado, 0) as total_presupuestado,
  coalesce(g.total_gastado, 0)       as total_gastado,
  (select coalesce(sum(fm2.monto_presupuestado - fm2.ahorro_arrastrado), 0)
   from public.fondos_mensuales fm2
   where fm2.periodo_id = pm.id and fm2.tipo in ('ahorro', 'inversion'))
  + (select coalesce(sum(pa.monto), 0)
     from public.plata_apartada pa
     where pa.periodo_id = pm.id and pa.origen <> 'conversion')
                                     as monto_ahorro_inversion,
  (select coalesce(sum(cc.monto_total - coalesce(p.sum_pagado, 0)), 0)
   from public.compras_cuotas cc
   join public.tarjetas_credito tc on tc.id = cc.tarjeta_id
   left join (
     select compra_cuota_id, sum(monto) as sum_pagado
     from public.movimientos
     where compra_cuota_id is not null
     group by compra_cuota_id
   ) p on p.compra_cuota_id = cc.id
   where tc.usuario_id = pm.usuario_id
     and cc.primer_periodo_impacto <= pm.periodo
     and cc.primer_periodo_impacto + ((cc.cantidad_cuotas - 1) || ' months')::interval > pm.periodo)
                                     as deuda_tc_comprometida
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
order by pm.periodo desc;

-- -----------------------------------------------------------------------------
-- 3. Funciones internas
-- -----------------------------------------------------------------------------
create function public.fn_pesos(p_monto numeric)
returns text language sql immutable set search_path = '' as $$
  select '$ ' || translate(to_char(p_monto, 'FM999,999,999,990.00'), ',.', '.,');
$$;

create function public.fn_sin_asignar(p_periodo_id uuid)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce(
    (select dinero_sin_asignar from public.v_resumen_periodo where periodo_id = p_periodo_id), 0);
$$;

-- Hoy en Argentina, llevado adentro del mes pedido.
create function public.fn_fecha_en_periodo(p_periodo date)
returns date language sql stable set search_path = '' as $$
  select least(
    greatest((now() at time zone 'America/Argentina/Buenos_Aires')::date, p_periodo),
    (p_periodo + interval '1 month' - interval '1 day')::date);
$$;

-- Bloquea el mes y revisa que sea del usuario y este abierto. El bloqueo evita
-- que dos operaciones a la vez usen la misma plata.
create function public.fn_abrir_periodo_propio(p_periodo_id uuid)
returns public.periodos_mes language plpgsql security invoker set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'No autenticado';
  end if;
  select * into v_periodo from public.periodos_mes
  where id = p_periodo_id and usuario_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'El mes todavía no está armado.';
  end if;
  if v_periodo.estado = 'cerrado' then
    raise exception 'El mes está cerrado: no se puede mover plata.';
  end if;
  return v_periodo;
end
$$;

-- Toma plata de lo sin asignar (p_fondo_id null) o de lo que le queda a un fondo.
-- Quien llama registra despues la plata apartada por el mismo monto.
create function public.fn_tomar_plata(p_periodo_id uuid, p_fondo_id uuid, p_monto numeric)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_fondo public.fondos_mensuales%rowtype;
  v_hay numeric;
begin
  if p_fondo_id is null then
    v_hay := public.fn_sin_asignar(p_periodo_id);
    if p_monto > v_hay then
      raise exception 'No alcanza: sin asignar hay %.', public.fn_pesos(greatest(v_hay, 0));
    end if;
    return;
  end if;

  select * into v_fondo from public.fondos_mensuales
  where id = p_fondo_id and periodo_id = p_periodo_id
  for update;
  if not found then
    raise exception 'No se encontró el fondo de este mes.';
  end if;

  select v_fondo.monto_presupuestado - coalesce(sum(m.monto), 0) into v_hay
  from public.movimientos m
  join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
  where cm.fondo_mensual_id = p_fondo_id;
  if p_monto > v_hay then
    raise exception 'No alcanza: en % quedan %.', v_fondo.nombre, public.fn_pesos(greatest(v_hay, 0));
  end if;

  update public.fondos_mensuales
  set monto_presupuestado = monto_presupuestado - p_monto
  where id = p_fondo_id;
end
$$;

-- Lo que un fondo de ahorro/inversion junto en la app antes de un mes.
create function public.fn_ahorrado_antes(p_plantilla_id uuid, p_periodo date)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(fm.monto_presupuestado - fm.ahorro_arrastrado - coalesce(g.gastado, 0)), 0)
  from public.fondos_mensuales fm
  join public.periodos_mes pm on pm.id = fm.periodo_id
  left join lateral (
    select sum(m.monto) as gastado
    from public.categorias_mensuales cm
    join public.movimientos m on m.categoria_mensual_id = cm.id
    where cm.fondo_mensual_id = fm.id
  ) g on true
  where fm.plantilla_id = p_plantilla_id and pm.periodo < p_periodo;
$$;

-- Aportes automaticos del mes, por orden de creacion. Lo que no alcanza queda
-- pendiente; un frasco casi lleno recibe solo lo que le falta.
create function public.fn_aportes_automaticos(p_periodo_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
  v_frasco record;
  v_aporte numeric;
  v_pesos numeric;
  v_cotizacion numeric;
  v_tipo text;
begin
  select * into v_periodo from public.periodos_mes where id = p_periodo_id;

  -- Una cotizacion vieja daria un monto equivocado: ahi el aporte queda pendiente.
  select c.valor, c.tipo into v_cotizacion, v_tipo
  from public.cotizaciones_usuario c
  where c.usuario_id = v_periodo.usuario_id and c.tipo in ('mep', 'oficial')
    and c.actualizado_en > now() - interval '3 days'
  order by (c.tipo = 'mep') desc
  limit 1;

  for v_frasco in
    select * from public.v_frascos
    where usuario_id = v_periodo.usuario_id
      and archivado_at is null and aporte_automatico is not null
    order by created_at, nombre
  loop
    v_aporte := least(v_frasco.aporte_automatico,
                      coalesce(v_frasco.tope - v_frasco.saldo, v_frasco.aporte_automatico));
    continue when v_aporte <= 0;

    v_pesos := case when v_frasco.moneda = 'USD'
                    then round(v_aporte * v_cotizacion, 2) else v_aporte end;

    if v_pesos is null or v_pesos > public.fn_sin_asignar(p_periodo_id) then
      insert into public.aportes_pendientes (frasco_id, periodo_id, monto, motivo)
      values (v_frasco.id, p_periodo_id, v_aporte,
              case when v_pesos is null then 'sin_cotizacion' else 'sin_plata' end)
      on conflict do nothing;
      continue;
    end if;

    insert into public.plata_apartada
      (usuario_id, periodo_id, frasco_id, monto, moneda, monto_original, cotizacion,
       tipo_cotizacion, origen, fecha)
    values
      (v_periodo.usuario_id, p_periodo_id, v_frasco.id, v_pesos, v_frasco.moneda,
       case when v_frasco.moneda = 'USD' then v_aporte end,
       case when v_frasco.moneda = 'USD' then v_cotizacion end,
       case when v_frasco.moneda = 'USD' then v_tipo end,
       'automatico', public.fn_fecha_en_periodo(v_periodo.periodo));
  end loop;
end
$$;

revoke execute on function
  public.fn_pesos(numeric),
  public.fn_sin_asignar(uuid),
  public.fn_fecha_en_periodo(date),
  public.fn_abrir_periodo_propio(uuid),
  public.fn_tomar_plata(uuid, uuid, numeric),
  public.fn_ahorrado_antes(uuid, date),
  public.fn_aportes_automaticos(uuid)
from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Guardar, sacar, borrar un movimiento y cerrar un frasco
-- -----------------------------------------------------------------------------
create function public.mover_plata_frasco(
  p_frasco_id uuid,
  p_periodo_id uuid,
  p_monto numeric,
  p_fondo_id uuid default null,
  p_cotizacion numeric default null,
  p_tipo_cotizacion text default null,
  p_nota text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
  v_frasco record;
  v_monto numeric := round(p_monto, 2);
  v_pesos numeric;
  v_id uuid;
begin
  if v_monto is null or v_monto = 0 then
    raise exception 'El monto debe ser mayor a 0.';
  end if;
  v_periodo := public.fn_abrir_periodo_propio(p_periodo_id);

  perform 1 from public.frascos
  where id = p_frasco_id and usuario_id = v_periodo.usuario_id and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró el frasco.';
  end if;
  select * into v_frasco from public.v_frascos where id = p_frasco_id;

  if v_frasco.moneda = 'USD' then
    if p_cotizacion is null or p_cotizacion <= 0 then
      raise exception 'Falta la cotización del dólar.';
    end if;
    v_pesos := round(v_monto * round(p_cotizacion, 4), 2);
  else
    v_pesos := v_monto;
  end if;

  if v_monto > 0 then
    if v_frasco.saldo + v_monto > v_frasco.tope then
      raise exception 'Te pasás del tope: a % le faltan %.', v_frasco.nombre,
        case when v_frasco.moneda = 'USD' then 'USD ' else '$ ' end
        || substr(public.fn_pesos(greatest(v_frasco.tope - v_frasco.saldo, 0)), 3);
    end if;
    perform public.fn_tomar_plata(p_periodo_id, p_fondo_id, v_pesos);
  elsif v_frasco.saldo + v_monto < 0 then
    raise exception 'En % no hay tanta plata.', v_frasco.nombre;
  end if;

  insert into public.plata_apartada
    (usuario_id, periodo_id, frasco_id, fondo_origen_id, monto, moneda, monto_original,
     cotizacion, tipo_cotizacion, nota, fecha)
  values
    (v_periodo.usuario_id, p_periodo_id, p_frasco_id,
     case when v_monto > 0 then p_fondo_id end, v_pesos, v_frasco.moneda,
     case when v_frasco.moneda = 'USD' then v_monto end,
     case when v_frasco.moneda = 'USD' then round(p_cotizacion, 4) end,
     case when v_frasco.moneda = 'USD' then coalesce(p_tipo_cotizacion, 'manual') end,
     nullif(trim(p_nota), ''), public.fn_fecha_en_periodo(v_periodo.periodo))
  returning id into v_id;

  if v_monto > 0 then
    delete from public.aportes_pendientes
    where frasco_id = p_frasco_id and periodo_id = p_periodo_id;
  end if;
  return v_id;
end
$$;

comment on function public.mover_plata_frasco(uuid, uuid, numeric, uuid, numeric, text, text) is
  'Guarda (monto > 0) o saca (monto < 0) plata de un frasco. El monto va en la moneda del frasco.';

create function public.borrar_movimiento_frasco(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_mov public.plata_apartada%rowtype;
  v_saldo numeric;
begin
  select * into v_mov from public.plata_apartada
  where id = p_id and usuario_id = (select auth.uid());
  if not found then
    raise exception 'No se encontró el movimiento.';
  end if;
  perform public.fn_abrir_periodo_propio(v_mov.periodo_id);
  if v_mov.origen = 'conversion' then
    raise exception 'Es lo que ya tenías ahorrado. Si querés usarlo, sacalo del frasco.';
  end if;

  perform 1 from public.frascos where id = v_mov.frasco_id for update;
  if v_mov.monto > 0 then
    select saldo into v_saldo from public.v_frascos where id = v_mov.frasco_id;
    if v_saldo < coalesce(v_mov.monto_original, v_mov.monto) then
      raise exception 'Ya sacaste parte de esa plata: borrá primero esa extracción.';
    end if;
  elsif public.fn_sin_asignar(v_mov.periodo_id) < -v_mov.monto then
    raise exception 'Esa plata ya no está sin asignar: no se puede devolver al frasco.';
  end if;

  delete from public.plata_apartada where id = p_id;
  if v_mov.monto > 0 and v_mov.fondo_origen_id is not null then
    update public.fondos_mensuales
    set monto_presupuestado = monto_presupuestado + v_mov.monto
    where id = v_mov.fondo_origen_id;
  end if;
end
$$;

comment on function public.borrar_movimiento_frasco(uuid) is
  'Deshace un pase de un mes abierto. La plata vuelve al fondo o a lo sin asignar.';

create function public.eliminar_frasco(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_frasco record;
begin
  perform 1 from public.frascos
  where id = p_id and usuario_id = (select auth.uid()) for update;
  if not found then
    raise exception 'No se encontró el frasco.';
  end if;
  select * into v_frasco from public.v_frascos where id = p_id;
  if v_frasco.movimientos = 0 then
    delete from public.frascos where id = p_id;
  elsif v_frasco.saldo <> 0 then
    raise exception 'El frasco todavía tiene plata: sacala antes de borrarlo.';
  else
    -- Los meses anteriores siguen necesitando sus movimientos.
    update public.frascos set archivado_at = now(), aporte_automatico = null where id = p_id;
    delete from public.aportes_pendientes where frasco_id = p_id;
  end if;
end
$$;

comment on function public.eliminar_frasco(uuid) is
  'Borra un frasco sin uso, o archiva uno vacio para conservar su historial.';

-- -----------------------------------------------------------------------------
-- 5. Armar el mes
-- -----------------------------------------------------------------------------
-- Cambia dos cosas:
--   * lo que sobro de los fondos de gasto queda sin asignar (antes iba al primer
--     fondo de ahorro/inversion). Cada fondo de ahorro o inversion conserva lo
--     suyo, y nada mas que lo suyo;
--   * al final se hacen los aportes automaticos a los frascos.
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
  v_ultimo_dia integer;
  v_arrastre numeric := 0;
  v_propio numeric;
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

  insert into public.periodos_mes (usuario_id, periodo, estado, inicializado_at, arrastra_saldo)
  values (v_usuario_id, p_periodo, 'borrador', now(), p_arrastrar_saldos)
  returning id into v_periodo_id;

  -- Lo que viene de los meses anteriores lo calcula la vista.
  select coalesce(r.saldo_arrastrado, 0) into v_arrastre
  from public.v_resumen_periodo r
  where r.periodo_id = v_periodo_id;

  for v_fondo_plantilla in
    select * from public.fondos_plantilla
    where usuario_id = v_usuario_id and activo = true
    order by prioridad asc, nombre asc
  loop
    v_propio := 0;
    if v_fondo_plantilla.tipo in ('ahorro', 'inversion') then
      -- Sin pasarse de la plata que realmente quedo.
      v_propio := greatest(least(
        public.fn_ahorrado_antes(v_fondo_plantilla.id, p_periodo), v_arrastre), 0);
      v_arrastre := v_arrastre - v_propio;
    end if;

    insert into public.fondos_mensuales
      (periodo_id, plantilla_id, nombre, monto_presupuestado, ahorro_arrastrado, tipo, prioridad)
    values (v_periodo_id, v_fondo_plantilla.id, v_fondo_plantilla.nombre,
            v_fondo_plantilla.monto_sugerido + v_propio, v_propio,
            v_fondo_plantilla.tipo, v_fondo_plantilla.prioridad)
    returning id into v_fondo_mensual_id;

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

  perform public.liquidar_cuotas_tarjetas_periodo(p_periodo);
  perform public.liquidar_suscripciones_periodo(p_periodo);
  perform public.fn_aportes_automaticos(v_periodo_id);

  return v_periodo_id;
end;
$$;

comment on function public.inicializar_periodo(date, boolean) is
  'Crea el mes desde la plantilla, trae ingresos fijos, liquida cuotas y suscripciones y hace los aportes automaticos a los frascos.';

drop function public.fn_saldo_en_metas(uuid);

-- Primer uso: el ahorro elegido nace como frasco, no como fondo.
create or replace function public.configurar_inicio(
  p_periodo date,
  p_fecha date,
  p_ingreso numeric,
  p_fondos jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo_id uuid;
  v_fondo record;
  v_fondo_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if jsonb_typeof(p_fondos) is distinct from 'array'
     or jsonb_array_length(p_fondos) not between 1 and 50 then
    raise exception 'Elegí al menos un fondo.';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(p_fondos) f
    where coalesce(f ->> 'tipo', 'gasto') <> 'ahorro'
  ) then
    raise exception 'Elegí al menos un fondo para tus gastos.';
  end if;
  if date_trunc('month', p_fecha)::date <> p_periodo then
    raise exception 'La fecha no es del mes que se está armando.';
  end if;

  -- Dos toques seguidos o dos telefonos: el segundo espera y despues falla.
  perform pg_advisory_xact_lock(hashtextextended('configurar_inicio' || v_usuario_id::text, 0));
  if exists (select 1 from public.fondos_plantilla where usuario_id = v_usuario_id) then
    raise exception 'Tu cuenta ya tiene fondos creados.';
  end if;

  for v_fondo in select value as f, ordinality as n from jsonb_array_elements(p_fondos) with ordinality
  loop
    continue when v_fondo.f ->> 'tipo' = 'ahorro';

    insert into public.fondos_plantilla (usuario_id, nombre, monto_sugerido, tipo, prioridad)
    values (
      v_usuario_id,
      trim(v_fondo.f ->> 'nombre'),
      coalesce((v_fondo.f ->> 'monto')::numeric, 0),
      coalesce(v_fondo.f ->> 'tipo', 'gasto')::public.tipo_fondo,
      v_fondo.n * 10
    )
    returning id into v_fondo_id;

    insert into public.categorias_plantilla (fondo_plantilla_id, nombre)
    select v_fondo_id, trim(c)
    from jsonb_array_elements_text(coalesce(v_fondo.f -> 'categorias', '[]'::jsonb)) as c;
  end loop;

  v_periodo_id := public.inicializar_periodo(p_periodo, true);
  -- Si el mes ya estaba armado sin fondos, se los agrega.
  perform public.sincronizar_fondos_desde_plantilla(p_periodo);

  if coalesce(p_ingreso, 0) > 0 then
    insert into public.ingresos (periodo_id, descripcion, monto, es_fijo, fecha)
    values (v_periodo_id, 'Ingreso mensual', p_ingreso, true, p_fecha);
  end if;

  -- Los frascos van al final: su primer aporte sale del ingreso recien cargado.
  insert into public.frascos (usuario_id, nombre, aporte_automatico)
  select v_usuario_id, trim(f ->> 'nombre'), nullif(coalesce((f ->> 'monto')::numeric, 0), 0)
  from jsonb_array_elements(p_fondos) f
  where f ->> 'tipo' = 'ahorro';
  perform public.fn_aportes_automaticos(v_periodo_id);

  return v_periodo_id;
end
$$;

-- -----------------------------------------------------------------------------
-- 6. Convertir los fondos de ahorro en frascos
-- -----------------------------------------------------------------------------
create function public.fondos_por_convertir()
returns table (
  plantilla_id uuid, nombre text, saldo numeric, tope numeric, fecha date,
  aporte numeric, cargos text[]
) language sql stable security invoker set search_path = '' as $$
  select
    m.plantilla_id, m.nombre, greatest(m.acumulado, 0), m.meta_monto, m.meta_fecha,
    nullif(m.monto_sugerido, 0),
    -- Cobros que caen en este fondo: al convertirlo se quedarian sin categoria.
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
  where m.tipo = 'ahorro'
    and fp.usuario_id = (select auth.uid())
  order by fp.prioridad, fp.nombre;
$$;

comment on function public.fondos_por_convertir() is
  'Fondos de ahorro que todavia no son frascos, con el saldo que se propone.';

-- p_fondos: [{"plantilla_id", "saldo", "tope", "fecha", "aporte"}, ...], uno por
-- cada fondo de ahorro. Con p_simular se hace todo y se deshace: devuelve los
-- numeros exactos sin guardar nada.
--
-- Todo pasa en el ultimo mes armado; los anteriores no se tocan. De ese mes:
--   * cada fondo de ahorro queda en lo que ya se le habia gastado (vacio);
--   * lo ahorrado en la app se aparta en su frasco. Lo que venia de antes de usar
--     la app, o lo que la persona agregue al corregir, es saldo inicial y no se
--     descuenta de lo disponible;
--   * los fondos de inversion quedan con lo suyo: antes el primero podia tener
--     tambien la plata de los otros.
create function public.convertir_fondos_ahorro(p_fondos jsonb, p_simular boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo public.periodos_mes%rowtype;
  v_hay numeric := 0;
  v_antes numeric := 0;
  v_sin_asignar_antes numeric := 0;
  v_fondo record;
  v_frasco_id uuid;
  v_guardado numeric;
  v_apartar numeric;
  v_del_mes numeric;
  v_propio numeric;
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

  if not exists (select 1 from public.fondos_por_convertir()) then
    raise exception 'No hay fondos de ahorro para convertir.';
  end if;
  if exists (
    select 1 from public.fondos_por_convertir() c
    full join jsonb_array_elements(p_fondos) f on (f ->> 'plantilla_id')::uuid = c.plantilla_id
    where c.plantilla_id is null or f is null
       or (f ->> 'saldo') is null or (f ->> 'saldo')::numeric < 0
  ) then
    raise exception 'Revisá el saldo de cada fondo de ahorro.';
  end if;
  for v_fondo in select * from public.fondos_por_convertir() where cardinality(cargos) > 0 limit 1
  loop
    raise exception '% se cobra de %. Cambiale la categoría antes de convertir el fondo.',
      v_fondo.cargos[1], v_fondo.nombre;
  end loop;

  begin
    select total_ingresos + saldo_arrastrado - total_apartado, dinero_sin_asignar
      into v_antes, v_sin_asignar_antes
    from public.v_resumen_periodo where periodo_id = v_periodo.id;

    create temporary table tmp_convertir on commit drop as
    select
      fp.id as plantilla_id, fp.nombre, fp.tipo, fp.prioridad, fp.meta_inicial,
      fm.id as fondo_id,
      coalesce(fm.monto_presupuestado, 0) as presupuesto,
      coalesce(fm.ahorro_arrastrado, 0) as arrastrado,
      coalesce((
        select sum(m.monto) from public.movimientos m
        join public.categorias_mensuales cm on cm.id = m.categoria_mensual_id
        where cm.fondo_mensual_id = fm.id
      ), 0) as gastado,
      coalesce(public.fn_ahorrado_antes(fp.id, v_periodo.periodo), 0) as antes,
      (f ->> 'saldo')::numeric as saldo,
      (f ->> 'tope')::numeric as tope,
      (f ->> 'fecha')::date as fecha,
      nullif((f ->> 'aporte')::numeric, 0) as aporte
    from public.fondos_plantilla fp
    left join public.fondos_mensuales fm
      on fm.plantilla_id = fp.id and fm.periodo_id = v_periodo.id
    left join jsonb_array_elements(p_fondos) f on (f ->> 'plantilla_id')::uuid = fp.id
    where fp.usuario_id = v_usuario_id and fp.activo and fp.tipo in ('ahorro', 'inversion');

    -- La plata del mes que no esta comprometida en otros fondos.
    select greatest(0, coalesce(v_sin_asignar_antes, 0) + coalesce(sum(
      case when tipo = 'ahorro' then presupuesto - gastado else arrastrado end), 0))
    into v_hay from tmp_convertir where fondo_id is not null;

    for v_fondo in
      select * from tmp_convertir where tipo = 'ahorro' order by prioridad, nombre
    loop
      -- Aporte del mes sin lo que venia de antes; con lo de antes, lo ahorrado en la app.
      v_del_mes := v_fondo.presupuesto - v_fondo.arrastrado - v_fondo.gastado;
      v_guardado := v_fondo.antes + v_del_mes;
      v_apartar := greatest(0, least(
        v_guardado, round(v_fondo.saldo, 2) - v_fondo.meta_inicial, v_hay));
      v_hay := v_hay - v_apartar;
      v_del_mes := greatest(0, least(v_del_mes, v_apartar));

      if exists (
        select 1 from public.frascos where usuario_id = v_usuario_id
          and archivado_at is null and lower(trim(nombre)) = lower(trim(v_fondo.nombre))
      ) then
        raise exception 'Ya tenés un frasco que se llama %. Cambiale el nombre a uno de los dos.',
          v_fondo.nombre;
      end if;
      insert into public.frascos
        (usuario_id, nombre, tope, fecha_objetivo, saldo_inicial, aporte_automatico)
      values (v_usuario_id, trim(v_fondo.nombre), v_fondo.tope, v_fondo.fecha,
              round(v_fondo.saldo, 2) - v_apartar, v_fondo.aporte)
      returning id into v_frasco_id;

      insert into public.plata_apartada
        (usuario_id, periodo_id, frasco_id, monto, origen, nota, fecha)
      select v_usuario_id, v_periodo.id, v_frasco_id, x.monto, x.origen, x.nota,
             public.fn_fecha_en_periodo(v_periodo.periodo)
      from (values
        (v_apartar - v_del_mes, 'conversion', 'Lo que ya tenías en el fondo'),
        (v_del_mes, 'automatico', 'Aporte de este mes al fondo')
      ) x (monto, origen, nota)
      where x.monto > 0;

      -- Queda en el mes, vacio y con sus gastos si los tuvo.
      update public.fondos_mensuales
      set monto_presupuestado = v_fondo.gastado, ahorro_arrastrado = v_fondo.gastado,
          convertido = true
      where id = v_fondo.fondo_id;
      update public.fondos_plantilla set activo = false where id = v_fondo.plantilla_id;

      v_detalle := v_detalle || jsonb_build_object(
        'plantilla_id', v_fondo.plantilla_id, 'nombre', v_fondo.nombre,
        'saldo', round(v_fondo.saldo, 2), 'descontado', v_apartar);
    end loop;

    for v_fondo in
      select * from tmp_convertir
      where tipo = 'inversion' and fondo_id is not null order by prioridad, nombre
    loop
      v_propio := greatest(0, least(v_fondo.antes, v_hay));
      v_hay := v_hay - v_propio;
      update public.fondos_mensuales
      set monto_presupuestado = v_fondo.presupuesto - v_fondo.arrastrado + v_propio,
          ahorro_arrastrado = v_propio
      where id = v_fondo.fondo_id and ahorro_arrastrado <> v_propio;
    end loop;
    drop table tmp_convertir;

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

comment on function public.convertir_fondos_ahorro(jsonb, boolean) is
  'Pasa los fondos de ahorro a frascos con los saldos confirmados, en el ultimo mes armado. No toca los anteriores.';

revoke execute on function
  public.mover_plata_frasco(uuid, uuid, numeric, uuid, numeric, text, text),
  public.borrar_movimiento_frasco(uuid),
  public.eliminar_frasco(uuid),
  public.fondos_por_convertir(),
  public.convertir_fondos_ahorro(jsonb, boolean)
from public, anon;
grant execute on function
  public.mover_plata_frasco(uuid, uuid, numeric, uuid, numeric, text, text),
  public.borrar_movimiento_frasco(uuid),
  public.eliminar_frasco(uuid),
  public.fondos_por_convertir(),
  public.convertir_fondos_ahorro(jsonb, boolean)
to authenticated;
