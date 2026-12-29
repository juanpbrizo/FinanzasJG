import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '../supabase'

export interface TagCreado {
  nombre: string
  categoria_plantilla_id: string
  /** Solo si se creo para un mes. */
  fondo_mensual_id: string | null
  categoria_mensual_id: string | null
}

async function crearTag({
  nombre,
  periodoId,
}: {
  nombre: string
  /** Mes donde se va a usar ya mismo; sin el, queda para los proximos. */
  periodoId?: string
}): Promise<TagCreado> {
  const { data, error } = await getSupabase().rpc('crear_tag', {
    p_nombre: nombre,
    p_periodo_id: periodoId,
  })
  if (error) throw error
  return data as unknown as TagCreado
}

/** Crea un tag (o devuelve el que ya existe). Termina cuando las listas ya lo muestran. */
export function useCrearTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: crearTag,
    onSuccess: () =>
      Promise.all(
        ['fondos', 'fondosPlantilla', 'resumen'].map((clave) =>
          queryClient.invalidateQueries({ queryKey: [clave] }),
        ),
      ),
  })
}
