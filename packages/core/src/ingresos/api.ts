import { traerTodo } from '../cuenta/api'
import { toPeriodo } from '../formatters'
import { aPesos, type Moneda, type TipoCotizacionGasto } from '../moneda/cotizaciones'
import { getSupabase } from '../supabase'
import type { FechaISO } from '../tipos'
import type { GastoDelMes, IngresoDeHistoria, SalarioAnterior } from './evolucion'

/** Datos del formulario de ingreso; `monto` va en la moneda elegida. */
export interface DatosIngreso {
  descripcion: string
  monto: number
  moneda: Moneda
  cotizacion?: number | null
  tipo_cotizacion?: TipoCotizacionGasto | null
  fecha: FechaISO
  es_fijo: boolean
  cuenta_id?: string | null
}

/** Valida y arma las columnas de la base: monto siempre en pesos. */
export function filaIngreso(datos: DatosIngreso) {
  const descripcion = datos.descripcion.trim()
  if (!descripcion) throw new Error('Falta la descripción.')
  if (!Number.isFinite(datos.monto) || datos.monto <= 0) {
    throw new Error('El monto debe ser mayor a 0.')
  }
  if (!datos.fecha) throw new Error('Falta la fecha.')
  const comunes = {
    descripcion,
    fecha: datos.fecha,
    es_fijo: datos.es_fijo,
    cuenta_id: datos.cuenta_id || null,
  }
  if (datos.moneda !== 'USD') {
    return {
      ...comunes,
      monto: datos.monto,
      moneda: 'ARS',
      monto_original: null,
      cotizacion: null,
      tipo_cotizacion: null,
    }
  }
  const cotizacion = Number(datos.cotizacion)
  if (!Number.isFinite(cotizacion) || cotizacion <= 0) {
    throw new Error('Falta la cotización del dólar.')
  }
  return {
    ...comunes,
    monto: aPesos(datos.monto, cotizacion),
    moneda: 'USD',
    monto_original: datos.monto,
    cotizacion,
    tipo_cotizacion: datos.tipo_cotizacion || 'manual',
  }
}

export type FilaIngreso = ReturnType<typeof filaIngreso>

/** Cambia un ingreso fijo en su mes y en los siguientes ya armados. Devuelve cuántos más cambió. */
export async function editarIngresoFijo(id: string, fila: FilaIngreso): Promise<number> {
  const { data, error } = await getSupabase().rpc('editar_ingreso_fijo', {
    p_ingreso_id: id,
    p_descripcion: fila.descripcion,
    p_monto: fila.monto,
    p_fecha: fila.fecha,
    p_moneda: fila.moneda,
    p_monto_original: fila.monto_original ?? undefined,
    p_cotizacion: fila.cotizacion ?? undefined,
    p_tipo_cotizacion: fila.tipo_cotizacion ?? undefined,
    p_cuenta_id: fila.cuenta_id ?? undefined,
  })
  if (error) throw error
  return data ?? 0
}

/** Todos los ingresos, con el mes al que pertenecen. */
export async function obtenerHistoriaIngresos(): Promise<IngresoDeHistoria[]> {
  const supabase = getSupabase()
  const filas = await traerTodo((desde, hasta) =>
    supabase
      .from('ingresos')
      .select('id, monto, moneda, monto_original, es_fijo, periodos_mes!inner(periodo)')
      .order('id')
      .range(desde, hasta),
  )
  return filas.map((f) => ({
    periodo: f.periodos_mes.periodo,
    monto: Number(f.monto),
    moneda: f.moneda,
    monto_original: f.monto_original === null ? null : Number(f.monto_original),
    es_fijo: f.es_fijo,
  }))
}

export async function obtenerGastosPorMes(): Promise<GastoDelMes[]> {
  const { data, error } = await getSupabase()
    .from('v_resumen_periodo')
    .select('periodo, total_gastado')
    .order('periodo')
  if (error) throw error
  return data.map((f) => ({ periodo: f.periodo, gastado: Number(f.total_gastado) }))
}

export async function obtenerSalariosAnteriores(): Promise<SalarioAnterior[]> {
  const { data, error } = await getSupabase()
    .from('salarios_anteriores')
    .select('periodo, monto, moneda')
    .order('periodo', { ascending: false })
  if (error) throw error
  return data.map((f) => ({ ...f, monto: Number(f.monto) }))
}

/** Guarda el salario de un mes viejo (o corrige el que había). */
export async function guardarSalarioAnterior(datos: SalarioAnterior) {
  if (!/^\d{4}-\d{2}-01$/.test(datos.periodo)) throw new Error('Elegí el mes.')
  if (datos.periodo > toPeriodo()) throw new Error('Ese mes todavía no llegó.')
  if (!Number.isFinite(datos.monto) || datos.monto <= 0) {
    throw new Error('El monto debe ser mayor a 0.')
  }
  const { error } = await getSupabase()
    .from('salarios_anteriores')
    .upsert(datos, { onConflict: 'usuario_id,periodo' })
  if (error) throw error
}

export async function borrarSalarioAnterior(periodo: string) {
  const { error } = await getSupabase().from('salarios_anteriores').delete().eq('periodo', periodo)
  if (error) throw error
}
