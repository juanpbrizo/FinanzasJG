-- F3: metas de ahorro en los fondos de ahorro o inversion.
-- La meta vive en la plantilla del fondo (se repite todos los meses). Lo
-- ahorrado es lo que ya tenias al empezar (meta_inicial) mas lo asignado al
-- fondo cada mes menos lo que se saco de el (gastos cargados en ese fondo).

alter table public.fondos_plantilla
  add column if not exists meta_monto numeric(14, 2),
  add column if not exists meta_fecha date,
  add column if not exists meta_inicial numeric(14, 2) not null default 0;

alter table public.fondos_plantilla drop constraint if exists fondos_plantilla_meta_chk;
alter table public.fondos_plantilla
  add constraint fondos_plantilla_meta_chk check (
    (meta_monto is null and meta_fecha is null)
    or (meta_monto > 0 and tipo in ('ahorro', 'inversion'))
  );

comment on column public.fondos_plantilla.meta_monto is 'Objetivo de ahorro (F3).';
comment on column public.fondos_plantilla.meta_fecha is 'Fecha para llegar al objetivo (opcional).';
comment on column public.fondos_plantilla.meta_inicial is 'Lo que ya estaba ahorrado antes de usar la app.';

create or replace view public.v_metas_ahorro
with (security_invoker = true) as
with por_mes as (
  select
    fm.plantilla_id,
    pm.periodo,
    fm.monto_presupuestado,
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
  'Fondos de ahorro/inversion con su meta y lo acumulado: inicial + asignado - retirado en todos los meses.';
grant select on public.v_metas_ahorro to authenticated;
