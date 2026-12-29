import { detalleMoneda } from '../moneda/cotizaciones'
import { getSupabase } from '../supabase'
import {
  escaparLike,
  normalizarFiltros,
  type FiltrosMovimientos,
  type FiltrosNormalizados,
} from './filtros'
import type { MedioPago } from '../tipos'

/** Tope de filas por busqueda: alcanza para revisar y evita traer años enteros. */
export const LIMITE_RESULTADOS = 300

/**
 * Busca movimientos de todos los meses con filtros.
 * La pertenencia al usuario la garantiza RLS.
 */
export async function buscarMovimientos(
  filtrosCrudos: Partial<FiltrosMovimientos> | FiltrosNormalizados,
) {
  const filtros = normalizarFiltros(filtrosCrudos as Partial<FiltrosMovimientos>)
  const supabase = getSupabase()

  let query = supabase
    .from('movimientos')
    .select(
      `
      id,
      fecha_transaccion,
      descripcion,
      monto,
      medio_pago,
      moneda,
      monto_original,
      cotizacion,
      numero_cuota,
      total_cuotas,
      categorias_mensuales!inner(
        nombre,
        fondos_mensuales!inner(nombre, periodos_mes!inner(periodo))
      )
    `,
      { count: 'exact' },
    )
    .order('fecha_transaccion', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(LIMITE_RESULTADOS)

  if (filtros.texto) query = query.ilike('descripcion', `%${escaparLike(filtros.texto)}%`)
  if (filtros.fondo) query = query.eq('categorias_mensuales.fondos_mensuales.nombre', filtros.fondo)
  if (filtros.categoria) query = query.eq('categorias_mensuales.nombre', filtros.categoria)
  if (filtros.medioPago) query = query.eq('medio_pago', filtros.medioPago as MedioPago)
  if (filtros.desde) query = query.gte('fecha_transaccion', filtros.desde)
  if (filtros.hasta) query = query.lte('fecha_transaccion', filtros.hasta)
  if (filtros.montoMin !== undefined) query = query.gte('monto', filtros.montoMin)
  if (filtros.montoMax !== undefined) query = query.lte('monto', filtros.montoMax)

  const { data, error, count } = await query
  if (error) throw error

  const filas = (data ?? []).map((m) => ({
    id: m.id,
    fecha: m.fecha_transaccion,
    descripcion: m.descripcion,
    monto: Number(m.monto),
    medioPago: m.medio_pago,
    /** F1: "USD 10,00 a $ 1.500" en gastos en dolares. */
    enDolares: detalleMoneda(m),
    cuota: m.numero_cuota ? `${m.numero_cuota}/${m.total_cuotas}` : null,
    categoria: m.categorias_mensuales?.nombre ?? '',
    fondo: m.categorias_mensuales?.fondos_mensuales?.nombre ?? '',
    periodo: m.categorias_mensuales?.fondos_mensuales?.periodos_mes?.periodo ?? null,
  }))

  return { filas, total: count ?? filas.length }
}
