-- Abrir la app a otras personas: primer uso guiado, borrar la cuenta y
-- referencias que no pueden apuntar a datos de otro usuario.

-- 1. Suscripciones: la politica solo miraba usuario_id, asi que se podia
--    guardar una suscripcion apuntando a la tarjeta o la categoria de otro.
drop policy if exists suscripciones_acceso_usuario on public.suscripciones;
create policy suscripciones_acceso_usuario on public.suscripciones
  for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (
    usuario_id = (select auth.uid())
    and (tarjeta_id is null or public.es_tarjeta_propia(tarjeta_id))
    and (categoria_plantilla_id is null
         or public.es_categoria_plantilla_propia(categoria_plantilla_id))
  );

-- 2. Primer uso: crea los fondos y categorias elegidos, arma el mes y carga el
--    ingreso, todo o nada.
--    p_fondos: [{"nombre", "tipo", "monto", "categorias": ["...", ...]}, ...]
create or replace function public.configurar_inicio(
  p_periodo date,
  p_fecha date,
  p_ingreso numeric,
  p_fondos jsonb
)
returns uuid language plpgsql security invoker set search_path = '' as $$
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

  return v_periodo_id;
end
$$;

comment on function public.configurar_inicio(date, date, numeric, jsonb) is
  'Primer uso: crea la plantilla elegida, arma el mes y carga el ingreso fijo.';

revoke execute on function public.configurar_inicio(date, date, numeric, jsonb) from public, anon;
grant execute on function public.configurar_inicio(date, date, numeric, jsonb) to authenticated;

-- 3. Borrar la propia cuenta. Todas las tablas cuelgan de auth.users con
--    ON DELETE CASCADE, asi que alcanza con borrar el usuario.
create or replace function public.eliminar_mi_cuenta()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_usuario_id uuid := (select auth.uid());
begin
  if v_usuario_id is null then
    raise exception 'No autenticado';
  end if;
  delete from auth.users where id = v_usuario_id;
end
$$;

comment on function public.eliminar_mi_cuenta() is
  'Borra el usuario que la llama y, en cascada, todos sus datos. No se puede deshacer.';

revoke execute on function public.eliminar_mi_cuenta() from public, anon;
grant execute on function public.eliminar_mi_cuenta() to authenticated;
