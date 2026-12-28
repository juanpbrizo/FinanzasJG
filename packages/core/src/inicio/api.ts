import { getSupabase } from '../supabase'
import type { FondoSugerido } from './sugeridos'

export type FondoElegido = Pick<FondoSugerido, 'nombre' | 'tipo' | 'categorias'> & { monto: number }

/** Crea los fondos elegidos, arma el mes y carga el ingreso fijo: todo o nada. */
export async function configurarInicio(datos: {
  periodo: string
  fecha: string
  ingreso: number
  fondos: FondoElegido[]
}) {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('configurar_inicio', {
    p_periodo: datos.periodo,
    p_fecha: datos.fecha,
    p_ingreso: datos.ingreso,
    p_fondos: datos.fondos.map(({ nombre, tipo, categorias, monto }) => ({
      nombre,
      tipo,
      categorias,
      monto,
    })),
  })
  if (error) throw error
  return data
}
