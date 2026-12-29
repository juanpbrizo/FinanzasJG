-- Usar la app sin fondos: un solo numero de plata disponible y tags por gasto.
--
-- Los tags son las categorias de siempre. Cada gasto sigue teniendo su fondo por
-- detras (asi se puede ir y volver sin perder nada), pero en este modo no se ven
-- ni limitan: los tags nuevos van al fondo "Gastos", que se crea solo.
--
-- Requiere 20261229100000 (plata apartada). Redefine fn_sin_asignar.
-- NO toca v_resumen_periodo ni inicializar_periodo.

-- -----------------------------------------------------------------------------
-- 1. Como usa la app cada persona
-- -----------------------------------------------------------------------------
create table public.preferencias_usuario (
  usuario_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  usa_fondos     boolean not null default true,
  actualizado_at timestamptz not null default now()
);

comment on table public.preferencias_usuario is
  'Preferencias de la cuenta, iguales en web y telefono. Sin fila = con fondos.';

alter table public.preferencias_usuario enable row level security;
create policy "preferencias_usuario propias" on public.preferencias_usuario
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
revoke all on public.preferencias_usuario from anon, authenticated;
grant select, insert, update on public.preferencias_usuario to authenticated;

-- Fondo que junta los tags creados al cargar un gasto. Uno por persona.
alter table public.fondos_plantilla
  add column para_tags boolean not null default false;
create unique index fondos_plantilla_para_tags_uq
  on public.fondos_plantilla (usuario_id) where para_tags;
comment on column public.fondos_plantilla.para_tags is
  'Recibe los tags nuevos de quien usa la app sin fondos.';

-- -----------------------------------------------------------------------------
-- 2. La plata libre del mes sin mirar los topes de los fondos
-- -----------------------------------------------------------------------------
-- libre = ingresos + arrastre - apartado - gastado - lo que sigue guardado en
-- fondos de ahorro o inversion que todavia no pasaron a su seccion.
-- Solo tiene filas para quien usa la app sin fondos: asi la app sabe el modo.
create view public.v_plata_sin_fondos
with (security_invoker = true) as
select
  r.periodo_id,
  r.usuario_id,
  coalesce(g.guardado, 0)::numeric(14, 2) as guardado_en_fondos,
  (r.total_ingresos + r.saldo_arrastrado - r.total_apartado - r.total_gastado
    - coalesce(g.guardado, 0))::numeric(14, 2) as libre
from public.v_resumen_periodo r
join public.preferencias_usuario p on p.usuario_id = r.usuario_id and not p.usa_fondos
left join lateral (
  select sum(greatest(fm.monto_presupuestado - coalesce(m.gastado, 0), 0)) as guardado
  from public.fondos_mensuales fm
  left join lateral (
    select sum(mov.monto) as gastado
    from public.categorias_mensuales cm
    join public.movimientos mov on mov.categoria_mensual_id = cm.id
    where cm.fondo_mensual_id = fm.id
  ) m on true
  where fm.periodo_id = r.periodo_id and fm.tipo in ('ahorro', 'inversion')
) g on true;

comment on view public.v_plata_sin_fondos is
  'Plata libre de cada mes para quien usa la app sin fondos (sin filas para el resto).';
revoke all on public.v_plata_sin_fondos from anon, authenticated;
grant select on public.v_plata_sin_fondos to authenticated;

-- Frascos, deudas e inversiones toman la plata con esta funcion: sin fondos, lo
-- que hay para usar es la plata libre y no lo que falta repartir.
create or replace function public.fn_sin_asignar(p_periodo_id uuid)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce(
    (select libre from public.v_plata_sin_fondos where periodo_id = p_periodo_id),
    (select dinero_sin_asignar from public.v_resumen_periodo where periodo_id = p_periodo_id),
    0);
$$;

-- -----------------------------------------------------------------------------
-- 3. Crear un tag al cargar un gasto
-- -----------------------------------------------------------------------------
-- Deja el tag en la plantilla y, si se pide, en un mes. Si ya hay uno con ese
-- nombre lo reusa. Devuelve los ids para elegirlo en el formulario.
create function public.crear_tag(p_nombre text, p_periodo_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  v_estado public.estado_periodo;
  v_fondo public.fondos_plantilla%rowtype;
  v_categoria public.categorias_plantilla%rowtype;
  v_fondo_mensual_id uuid;
  v_categoria_mensual_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  if length(v_nombre) not between 1 and 40 then
    raise exception 'El tag tiene que tener entre 1 y 40 letras.';
  end if;
  if p_periodo_id is not null then
    select estado into v_estado from public.periodos_mes
    where id = p_periodo_id and usuario_id = v_usuario_id;
    if not found then
      raise exception 'El mes todavía no está armado.';
    end if;
    if v_estado = 'cerrado' then
      raise exception 'El mes está cerrado: no se pueden agregar tags.';
    end if;
  end if;

  -- Dos toques seguidos o dos telefonos: el segundo encuentra el tag ya creado.
  perform pg_advisory_xact_lock(hashtextextended('crear_tag' || v_usuario_id::text, 0));

  -- Los fondos de ahorro o inversion no cuentan: ahi un gasto es sacar ahorros.
  select cp.* into v_categoria
  from public.categorias_plantilla cp
  join public.fondos_plantilla fp on fp.id = cp.fondo_plantilla_id
  where fp.usuario_id = v_usuario_id and fp.activo and cp.activo
    and fp.tipo not in ('ahorro', 'inversion') and lower(cp.nombre) = lower(v_nombre)
  order by fp.para_tags desc, cp.created_at
  limit 1;

  if found then
    select * into v_fondo from public.fondos_plantilla where id = v_categoria.fondo_plantilla_id;
  else
    select * into v_fondo from public.fondos_plantilla
    where usuario_id = v_usuario_id and (para_tags or (nombre = 'Gastos' and tipo = 'gasto'))
    order by para_tags desc
    limit 1;
    if found then
      update public.fondos_plantilla set para_tags = true, activo = true where id = v_fondo.id;
    else
      insert into public.fondos_plantilla (usuario_id, nombre, tipo, para_tags)
      values (
        v_usuario_id,
        case when exists (
          select 1 from public.fondos_plantilla
          where usuario_id = v_usuario_id and nombre = 'Gastos'
        ) then 'Gastos con tags' else 'Gastos' end,
        'gasto', true)
      returning * into v_fondo;
    end if;

    insert into public.categorias_plantilla (fondo_plantilla_id, nombre)
    values (v_fondo.id, v_nombre)
    on conflict (fondo_plantilla_id, nombre) do update set activo = true
    returning * into v_categoria;
  end if;

  if p_periodo_id is not null then
    select id into v_fondo_mensual_id from public.fondos_mensuales
    where periodo_id = p_periodo_id
      and (plantilla_id = v_fondo.id or nombre = v_fondo.nombre)
    order by (plantilla_id = v_fondo.id) desc nulls last
    limit 1;
    if v_fondo_mensual_id is null then
      insert into public.fondos_mensuales
        (periodo_id, plantilla_id, nombre, monto_presupuestado, tipo, prioridad)
      values (p_periodo_id, v_fondo.id, v_fondo.nombre, v_fondo.monto_sugerido,
              v_fondo.tipo, v_fondo.prioridad)
      returning id into v_fondo_mensual_id;
    end if;

    insert into public.categorias_mensuales (fondo_mensual_id, plantilla_id, nombre)
    values (v_fondo_mensual_id, v_categoria.id, v_categoria.nombre)
    on conflict (fondo_mensual_id, nombre) do update set plantilla_id = excluded.plantilla_id
    returning id into v_categoria_mensual_id;
  end if;

  return jsonb_build_object(
    'nombre', v_categoria.nombre,
    'categoria_plantilla_id', v_categoria.id,
    'fondo_mensual_id', v_fondo_mensual_id,
    'categoria_mensual_id', v_categoria_mensual_id);
end
$$;

comment on function public.crear_tag(text, uuid) is
  'Crea (o reusa) un tag de gasto en la plantilla y, si se pasa un mes, tambien en ese mes.';
revoke execute on function public.crear_tag(text, uuid) from public, anon;
grant execute on function public.crear_tag(text, uuid) to authenticated;
