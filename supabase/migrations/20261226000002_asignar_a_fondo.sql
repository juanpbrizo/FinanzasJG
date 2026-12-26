-- =============================================================================
-- app-finanzas :: Pasar plata de "sin asignar" a un fondo
-- =============================================================================
-- Hasta ahora solo se podia mover presupuesto entre dos fondos. Ahora tambien se
-- puede sumar a un fondo parte del dinero sin asignar del mes. Queda en el mismo
-- historial: una transferencia sin fondo de origen salio de "sin asignar".
-- Requiere 20261226000001 (la vista que calcula el saldo arrastrado en vivo).

alter table public.transferencias_fondos
  alter column fondo_origen_id drop not null;

comment on column public.transferencias_fondos.fondo_origen_id is
  'Fondo del que salio la plata. NULL = dinero sin asignar del mes.';

create or replace function public.asignar_a_fondo(
  p_periodo_id uuid,
  p_destino_id uuid,
  p_monto numeric,
  p_motivo text default 'Dinero sin asignar'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
  v_periodo public.periodos_mes%rowtype;
  v_monto numeric := round(p_monto, 2);
  v_sin_asignar numeric;
  v_transferencia_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;

  if v_monto is null or v_monto <= 0 then
    raise exception 'Monto debe ser positivo';
  end if;

  -- El bloqueo evita que dos asignaciones a la vez usen la misma plata.
  select * into v_periodo
  from public.periodos_mes
  where id = p_periodo_id and usuario_id = v_usuario_id
  for update;

  if not found then
    raise exception 'Periodo no encontrado o sin permiso';
  end if;

  if v_periodo.estado = 'cerrado' then
    raise exception 'No se puede transferir en un periodo cerrado';
  end if;

  if not exists (
    select 1 from public.fondos_mensuales
    where id = p_destino_id and periodo_id = p_periodo_id
  ) then
    raise exception 'Fondo destino no encontrado';
  end if;

  select r.dinero_sin_asignar into v_sin_asignar
  from public.v_resumen_periodo r
  where r.usuario_id = v_usuario_id and r.periodo_id = p_periodo_id;

  if v_monto > coalesce(v_sin_asignar, 0) then
    raise exception 'No alcanza el dinero sin asignar: quedan %',
      to_char(greatest(coalesce(v_sin_asignar, 0), 0), 'FM999999999990.00');
  end if;

  insert into public.transferencias_fondos (periodo_id, fondo_origen_id, fondo_destino_id, monto, motivo)
  values (p_periodo_id, null, p_destino_id, v_monto, p_motivo)
  returning id into v_transferencia_id;

  update public.fondos_mensuales
  set monto_presupuestado = monto_presupuestado + v_monto
  where id = p_destino_id;

  return v_transferencia_id;
end
$$;

comment on function public.asignar_a_fondo(uuid, uuid, numeric, text) is
  'Suma a un fondo parte del dinero sin asignar del mes, sin pasarse de lo que hay.';

revoke execute on function public.asignar_a_fondo(uuid, uuid, numeric, text) from public, anon;
grant execute on function public.asignar_a_fondo(uuid, uuid, numeric, text) to authenticated;
