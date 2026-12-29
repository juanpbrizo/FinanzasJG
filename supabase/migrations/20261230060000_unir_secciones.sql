-- =============================================================================
-- app-finanzas :: Reglas comunes de frascos, deudas e inversiones
-- =============================================================================
-- Cada parte se programo por separado sobre plata_apartada. Ahora que estan
-- todas las columnas se cierran los cruces entre ellas. No cambia datos.

-- Cada movimiento va a un solo lugar: un frasco, una deuda o una inversion.
alter table public.plata_apartada
  drop constraint plata_apartada_inversion_chk,
  add constraint plata_apartada_un_destino_chk
    check (num_nonnulls(frasco_id, deuda_id, inversion_id) = 1);

comment on table public.plata_apartada is
  'Plata que sale de lo disponible del mes (monto > 0) o que vuelve (monto < 0). monto siempre en pesos. Va a un frasco, una deuda o una inversion.';

-- Igual que en 20261229100000, con dos cuidados: solo borra movimientos de
-- frascos (los pagos de deudas y las inversiones tienen su funcion) y, si el
-- fondo de origen ya se convirtio, la plata queda sin asignar en vez de volver a
-- un fondo que no se ve.
create or replace function public.borrar_movimiento_frasco(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_mov public.plata_apartada%rowtype;
  v_saldo numeric;
begin
  select * into v_mov from public.plata_apartada
  where id = p_id and usuario_id = (select auth.uid()) and frasco_id is not null;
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
    where id = v_mov.fondo_origen_id and not convertido;
  end if;
end
$$;

-- Igual que en 20261230030000, con el mismo cuidado por el fondo convertido.
create or replace function public.borrar_movimiento_inversion(p_id uuid)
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
    where id = v_mov.fondo_origen_id and not convertido;
  end if;
end
$$;

-- Las tablas mas viejas dependian de los permisos que Supabase daba solo. Los
-- proyectos nuevos ya no los dan (cambio de 2026), asi que se escriben aca. En
-- una base que ya los tiene no cambia nada: RLS sigue limitando a lo propio.
grant select, insert, update, delete on
  public.periodos_mes, public.fondos_plantilla, public.categorias_plantilla,
  public.fondos_mensuales, public.categorias_mensuales, public.ingresos,
  public.tarjetas_credito, public.compras_cuotas, public.movimientos,
  public.transferencias_fondos, public.suscripciones
to authenticated;
