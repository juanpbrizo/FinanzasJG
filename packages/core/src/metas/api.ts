import { getSupabase } from '../supabase'

export interface MetaAhorro {
  plantillaId: string
  nombre: string
  tipo: string
  aporteMensual: number
  objetivo: number | null
  fecha: string | null
  inicial: number
  acumulado: number
}

/** F3: fondos de ahorro/inversion con su meta y lo acumulado. */
export async function obtenerMetas(): Promise<MetaAhorro[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('v_metas_ahorro').select('*').order('nombre')
  if (error) throw error
  return (data ?? []).map((m) => ({
    plantillaId: m.plantilla_id as string,
    nombre: m.nombre ?? '',
    tipo: m.tipo ?? 'ahorro',
    aporteMensual: Number(m.monto_sugerido ?? 0),
    objetivo: m.meta_monto == null ? null : Number(m.meta_monto),
    fecha: m.meta_fecha ?? null,
    inicial: Number(m.meta_inicial ?? 0),
    acumulado: Number(m.acumulado ?? 0),
  }))
}

/** Define o quita (objetivo null) la meta de un fondo. */
export async function guardarMeta(
  plantillaId: string,
  meta: { objetivo: number | null; fecha: string | null; inicial: number },
) {
  if (meta.objetivo !== null && !(meta.objetivo > 0)) {
    throw new Error('El objetivo tiene que ser mayor a 0.')
  }
  if (!Number.isFinite(meta.inicial)) throw new Error('Lo ya ahorrado tiene que ser un número.')
  const supabase = getSupabase()
  const { error } = await supabase
    .from('fondos_plantilla')
    .update({
      meta_monto: meta.objetivo,
      meta_fecha: meta.objetivo === null ? null : meta.fecha || null,
      meta_inicial: meta.inicial,
    })
    .eq('id', plantillaId)
  if (error) throw error
}
