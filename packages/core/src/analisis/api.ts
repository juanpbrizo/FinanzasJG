import { getSupabase } from '../supabase'
import type { GastoHistorico } from './comparacion'

/**
 * Gastos entre `desdePeriodo` y `hastaPeriodo` (inclusive), con su fondo y su
 * mes, para comparar meses entre si. Se corta arriba para no traer las cuotas
 * de meses futuros. La pertenencia al usuario la garantiza RLS.
 */
export async function obtenerGastosEntre(
  desdePeriodo: string,
  hastaPeriodo: string,
): Promise<GastoHistorico[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('movimientos')
    .select(
      `monto, fecha_transaccion,
      categorias_mensuales!inner(
        fondos_mensuales!inner(nombre, periodos_mes!inner(periodo))
      )`,
    )
    .gte('categorias_mensuales.fondos_mensuales.periodos_mes.periodo', desdePeriodo)
    .lte('categorias_mensuales.fondos_mensuales.periodos_mes.periodo', hastaPeriodo)

  if (error) throw error
  return (data ?? []).map((m) => ({
    periodo: m.categorias_mensuales.fondos_mensuales.periodos_mes.periodo,
    fondo: m.categorias_mensuales.fondos_mensuales.nombre,
    fecha: m.fecha_transaccion,
    monto: Number(m.monto),
  }))
}
