-- =============================================================================
-- app-finanzas :: Deudas
-- =============================================================================
-- Un fondo de deuda era solo una etiqueta: no sabia cuanto se debia. Ahora cada
-- deuda guarda su saldo, en pesos o dolares, y baja con cada pago.
--
-- Un pago es plata apartada (20261229100000): sale de lo disponible en el
-- momento, desde "sin asignar" o desde un fondo, y no vuelve al mes siguiente.
-- Una deuda puede estar vinculada a un fondo de deuda, que sirve para separarle
-- plata cada mes, pero tambien funciona sola.
--
-- No cambia ningun dato cargado: los fondos de deuda siguen igual hasta que la
-- persona dice cuanto debe.

-- -----------------------------------------------------------------------------
-- 1. Tablas
-- -----------------------------------------------------------------------------
create table public.deudas (
  id                 uuid primary key default gen_random_uuid(),
  usuario_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre             text not null check (length(trim(nombre)) > 0),
  moneda             text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  monto_inicial      numeric(14, 2) not null check (monto_inicial > 0),
  fondo_plantilla_id uuid references public.fondos_plantilla (id) on delete set null,
  archivado_at       timestamptz,
  created_at         timestamptz not null default now()
);

create unique index deudas_usuario_nombre_uq
  on public.deudas (usuario_id, lower(trim(nombre))) where archivado_at is null;
create unique index deudas_fondo_uq
  on public.deudas (fondo_plantilla_id) where archivado_at is null;

comment on table public.deudas is
  'Lo que se debe. El saldo es monto_inicial + correcciones - pagos (v_deudas).';
comment on column public.deudas.monto_inicial is 'Cuanto se debia al cargarla, en la moneda de la deuda.';
comment on column public.deudas.fondo_plantilla_id is
  'Fondo de deuda que le separa plata cada mes. NULL = la deuda no tiene fondo.';

create table public.correcciones_deuda (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deuda_id   uuid not null references public.deudas (id) on delete cascade,
  monto      numeric(14, 2) not null check (monto <> 0),
  nota       text,
  fecha      date not null,
  created_at timestamptz not null default now()
);

create index correcciones_deuda_deuda_idx on public.correcciones_deuda (deuda_id, fecha desc);

comment on table public.correcciones_deuda is
  'Cambios de saldo que no son pagos (intereses, refinanciacion), en la moneda de la deuda. Positivo = se debe mas.';

-- Los pagos van en plata_apartada, igual que lo guardado en frascos.
alter table public.plata_apartada
  alter column frasco_id drop not null,
  add column deuda_id uuid references public.deudas (id) on delete cascade,
  add column movimiento_cuenta_id uuid references public.movimientos_cuenta (id) on delete set null,
  add constraint plata_apartada_deuda_chk
    check (deuda_id is null or (frasco_id is null and monto > 0));

create index plata_apartada_deuda_idx
  on public.plata_apartada (deuda_id, fecha desc) where deuda_id is not null;
create index plata_apartada_movimiento_cuenta_idx
  on public.plata_apartada (movimiento_cuenta_id) where movimiento_cuenta_id is not null;

comment on column public.plata_apartada.deuda_id is 'Deuda que baja con este pago.';
comment on column public.plata_apartada.movimiento_cuenta_id is
  'Egreso de la cuenta desde la que se pago (opcional). Se borra junto con el pago.';

alter table public.deudas enable row level security;
alter table public.correcciones_deuda enable row level security;

create policy "deudas propias" on public.deudas
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (
    usuario_id = (select auth.uid())
    and (fondo_plantilla_id is null or public.es_fondo_plantilla_propio(fondo_plantilla_id))
  );

create policy "correcciones_deuda propias" on public.correcciones_deuda
  for select to authenticated
  using (usuario_id = (select auth.uid()));

-- El saldo solo cambia con las funciones de abajo.
revoke all on public.deudas, public.correcciones_deuda from anon, authenticated;
grant select on public.deudas, public.correcciones_deuda to authenticated;
grant insert (nombre, moneda, monto_inicial, fondo_plantilla_id), update (nombre)
  on public.deudas to authenticated;

create view public.v_deudas
with (security_invoker = true) as
select
  d.id,
  d.usuario_id,
  d.nombre,
  d.moneda,
  d.monto_inicial,
  -- Si el fondo se quito o dejo de ser de deuda, la deuda sigue sin fondo.
  fp.id as fondo_plantilla_id,
  d.archivado_at,
  d.created_at,
  coalesce(p.pagado, 0) as pagado,
  d.monto_inicial + coalesce(c.corregido, 0) - coalesce(p.pagado, 0) as saldo
from public.deudas d
left join public.fondos_plantilla fp
  on fp.id = d.fondo_plantilla_id and fp.activo and fp.tipo = 'deuda'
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

-- -----------------------------------------------------------------------------
-- 2. Evolucion anual: pagar una deuda no es ahorrar
-- -----------------------------------------------------------------------------
-- Igual que en 20261229100000, sin contar los pagos de deudas como ahorro.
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
     where pa.periodo_id = pm.id and pa.origen <> 'conversion' and pa.deuda_id is null)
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
-- 3. Pagar, borrar un pago, corregir el saldo y eliminar
-- -----------------------------------------------------------------------------
create function public.pagar_deuda(
  p_deuda_id uuid,
  p_periodo_id uuid,
  p_monto numeric,
  p_fondo_id uuid default null,
  p_cotizacion numeric default null,
  p_tipo_cotizacion text default null,
  p_cuenta_id uuid default null,
  p_nota text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_periodo public.periodos_mes%rowtype;
  v_deuda record;
  v_cuenta public.cuentas%rowtype;
  v_monto numeric := round(p_monto, 2);
  v_pesos numeric;
  v_fecha date;
  v_movimiento_id uuid;
  v_id uuid;
begin
  if v_monto is null or v_monto <= 0 then
    raise exception 'El monto debe ser mayor a 0.';
  end if;
  v_periodo := public.fn_abrir_periodo_propio(p_periodo_id);
  v_fecha := public.fn_fecha_en_periodo(v_periodo.periodo);

  perform 1 from public.deudas
  where id = p_deuda_id and usuario_id = v_periodo.usuario_id and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró la deuda.';
  end if;
  select * into v_deuda from public.v_deudas where id = p_deuda_id;

  if v_monto > v_deuda.saldo then
    raise exception 'Es más de lo que debés: de % faltan %.', v_deuda.nombre,
      case when v_deuda.moneda = 'USD' then 'USD ' else '$ ' end
      || substr(public.fn_pesos(v_deuda.saldo), 3);
  end if;

  if v_deuda.moneda = 'USD' then
    if p_cotizacion is null or round(p_cotizacion, 4) <= 0 then
      raise exception 'Falta la cotización del dólar.';
    end if;
    v_pesos := round(v_monto * round(p_cotizacion, 4), 2);
  else
    v_pesos := v_monto;
  end if;

  perform public.fn_tomar_plata(p_periodo_id, p_fondo_id, v_pesos);

  if p_cuenta_id is not null then
    select * into v_cuenta from public.cuentas
    where id = p_cuenta_id and usuario_id = v_periodo.usuario_id;
    if not found then
      raise exception 'No se encontró la cuenta.';
    end if;
    if v_cuenta.moneda = 'USD' and v_deuda.moneda <> 'USD' then
      raise exception 'Una deuda en pesos se paga desde una cuenta en pesos.';
    end if;
    insert into public.movimientos_cuenta
      (usuario_id, tipo, desde_cuenta_id, monto, fecha, descripcion)
    values
      (v_periodo.usuario_id, 'egreso', p_cuenta_id,
       case when v_cuenta.moneda = 'USD' then v_monto else v_pesos end,
       v_fecha, 'Pago de deuda: ' || v_deuda.nombre)
    returning id into v_movimiento_id;
  end if;

  insert into public.plata_apartada
    (usuario_id, periodo_id, deuda_id, fondo_origen_id, movimiento_cuenta_id, monto, moneda,
     monto_original, cotizacion, tipo_cotizacion, nota, fecha)
  values
    (v_periodo.usuario_id, p_periodo_id, p_deuda_id, p_fondo_id, v_movimiento_id, v_pesos,
     v_deuda.moneda,
     case when v_deuda.moneda = 'USD' then v_monto end,
     case when v_deuda.moneda = 'USD' then round(p_cotizacion, 4) end,
     case when v_deuda.moneda = 'USD' then coalesce(p_tipo_cotizacion, 'manual') end,
     nullif(trim(p_nota), ''), v_fecha)
  returning id into v_id;
  return v_id;
end
$$;

comment on function public.pagar_deuda(uuid, uuid, numeric, uuid, numeric, text, uuid, text) is
  'Baja una deuda. El monto va en la moneda de la deuda; sale de lo sin asignar (p_fondo_id NULL) o de un fondo.';

create function public.borrar_pago_deuda(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_pago public.plata_apartada%rowtype;
begin
  select * into v_pago from public.plata_apartada
  where id = p_id and usuario_id = (select auth.uid()) and deuda_id is not null;
  if not found then
    raise exception 'No se encontró el pago.';
  end if;
  perform public.fn_abrir_periodo_propio(v_pago.periodo_id);

  -- Dos toques seguidos: el segundo no encuentra el pago y no devuelve nada.
  delete from public.plata_apartada where id = p_id;
  if not found then
    raise exception 'No se encontró el pago.';
  end if;
  delete from public.movimientos_cuenta where id = v_pago.movimiento_cuenta_id;
  -- Si el fondo ya es un frasco, la plata queda sin asignar.
  update public.fondos_mensuales
  set monto_presupuestado = monto_presupuestado + v_pago.monto
  where id = v_pago.fondo_origen_id and not convertido;
end
$$;

comment on function public.borrar_pago_deuda(uuid) is
  'Deshace un pago de un mes abierto: la deuda sube y la plata vuelve de donde salio.';

create function public.corregir_deuda(p_deuda_id uuid, p_saldo numeric, p_nota text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_saldo numeric;
begin
  if p_saldo is null or p_saldo < 0 then
    raise exception 'Revisá cuánto debés hoy.';
  end if;
  perform 1 from public.deudas
  where id = p_deuda_id and usuario_id = (select auth.uid()) and archivado_at is null
  for update;
  if not found then
    raise exception 'No se encontró la deuda.';
  end if;
  select saldo into v_saldo from public.v_deudas where id = p_deuda_id;
  if round(p_saldo, 2) = v_saldo then
    raise exception 'Ese ya es el saldo de la deuda.';
  end if;
  insert into public.correcciones_deuda (usuario_id, deuda_id, monto, nota, fecha)
  values ((select auth.uid()), p_deuda_id, round(p_saldo, 2) - v_saldo, nullif(trim(p_nota), ''),
          (now() at time zone 'America/Argentina/Buenos_Aires')::date);
end
$$;

comment on function public.corregir_deuda(uuid, numeric, text) is
  'Deja la deuda en el saldo indicado (intereses, refinanciacion) y anota la diferencia.';

create function public.eliminar_deuda(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.deudas
  where id = p_id and usuario_id = (select auth.uid()) for update;
  if not found then
    raise exception 'No se encontró la deuda.';
  end if;
  if exists (select 1 from public.plata_apartada where deuda_id = p_id) then
    -- Los meses en los que se pago siguen necesitando esos pagos.
    update public.deudas set archivado_at = now() where id = p_id;
  else
    delete from public.deudas where id = p_id;
  end if;
end
$$;

comment on function public.eliminar_deuda(uuid) is
  'Borra una deuda sin pagos, o la archiva si tuvo, para no cambiar los meses.';

revoke execute on function
  public.pagar_deuda(uuid, uuid, numeric, uuid, numeric, text, uuid, text),
  public.borrar_pago_deuda(uuid),
  public.corregir_deuda(uuid, numeric, text),
  public.eliminar_deuda(uuid)
from public, anon;
grant execute on function
  public.pagar_deuda(uuid, uuid, numeric, uuid, numeric, text, uuid, text),
  public.borrar_pago_deuda(uuid),
  public.corregir_deuda(uuid, numeric, text),
  public.eliminar_deuda(uuid)
to authenticated;
