import { getSupabase } from '../supabase'
import { normalizar, type Regla } from './aplicar'

export interface ReglaConNombres extends Regla {
  categoria: string
  fondo: string
}

export async function obtenerReglas(): Promise<ReglaConNombres[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('reglas_categoria')
    .select(
      'id, patron, categoria_plantilla_id, categorias_plantilla(nombre, fondos_plantilla(nombre))',
    )
    .order('patron')
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id,
    patron: r.patron,
    categoria_plantilla_id: r.categoria_plantilla_id,
    categoria: r.categorias_plantilla?.nombre ?? '',
    fondo: r.categorias_plantilla?.fondos_plantilla?.nombre ?? '',
  }))
}

/** Crea una regla; si ya habia una con el mismo patron, le cambia la categoria. */
export async function guardarRegla(patron: string, categoriaPlantillaId: string) {
  const limpio = normalizar(patron)
  if (limpio.length < 2) throw new Error('El texto a buscar necesita al menos 2 letras.')
  if (!categoriaPlantillaId) throw new Error('Elegí la categoría.')
  const supabase = getSupabase()
  const { data: existentes, error: errorBusqueda } = await supabase
    .from('reglas_categoria')
    .select('id, patron')
  if (errorBusqueda) throw errorBusqueda
  const igual = (existentes ?? []).find((r) => normalizar(r.patron) === limpio)
  const { error } = igual
    ? await supabase
        .from('reglas_categoria')
        .update({ categoria_plantilla_id: categoriaPlantillaId })
        .eq('id', igual.id)
    : await supabase
        .from('reglas_categoria')
        .insert([{ patron: limpio, categoria_plantilla_id: categoriaPlantillaId }])
  if (error) throw error
}

export async function eliminarRegla(id: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('reglas_categoria').delete().eq('id', id)
  if (error) throw error
}
