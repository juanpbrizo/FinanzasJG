import { getSupabase } from '../supabase'
import {
  leerDolarApi,
  TIPOS_COTIZACION,
  URL_DOLARAPI,
  type Cotizaciones,
  type TipoCotizacion,
} from './cotizaciones'

/** F1: ultimas cotizaciones guardadas del usuario. */
export async function obtenerCotizaciones(): Promise<Cotizaciones> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('cotizaciones_usuario')
    .select('tipo, valor, actualizado_en')
  if (error) throw error
  const resultado: Cotizaciones = {}
  for (const fila of data ?? []) {
    const tipo = fila.tipo as TipoCotizacion
    if (TIPOS_COTIZACION.includes(tipo)) {
      resultado[tipo] = { valor: Number(fila.valor), actualizado: fila.actualizado_en }
    }
  }
  return resultado
}

/** Guarda una o varias cotizaciones (pisando las anteriores). */
export async function guardarCotizaciones(valores: Partial<Record<TipoCotizacion, number>>) {
  const filas = Object.entries(valores)
    .filter(([, valor]) => Number.isFinite(valor) && Number(valor) > 0)
    .map(([tipo, valor]) => ({
      tipo,
      valor: Number(valor),
      actualizado_en: new Date().toISOString(),
    }))
  if (!filas.length) return
  const supabase = getSupabase()
  const { error } = await supabase
    .from('cotizaciones_usuario')
    .upsert(filas, { onConflict: 'usuario_id,tipo' })
  if (error) throw error
}

/** Trae las cotizaciones de dolarapi.com y las guarda. Devuelve las nuevas. */
export async function actualizarCotizacionesDesdeInternet(
  buscar: typeof fetch = fetch,
): Promise<Partial<Record<TipoCotizacion, number>>> {
  const respuesta = await buscar(URL_DOLARAPI)
  if (!respuesta.ok) throw new Error(`No se pudo consultar la cotización (${respuesta.status}).`)
  const valores = leerDolarApi(await respuesta.json())
  if (!Object.keys(valores).length) throw new Error('La cotización llegó vacía.')
  await guardarCotizaciones(valores)
  return valores
}
