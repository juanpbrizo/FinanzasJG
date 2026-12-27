import { getSupabase } from '../supabase'
import type { CambiosFila, FechaISO, Periodo } from '../tipos'
import { aPesos, type Moneda, type TipoCotizacionGasto } from '../moneda/cotizaciones'
import { claveResumen, type CargoCredito } from './resumenMes'

/** Datos del formulario de tarjeta (los numeros pueden venir como texto). */
export interface DatosTarjeta {
  nombre: string
  limite_total: number | string
  dia_cierre: number | string
  dia_vencimiento: number | string
}

/** Datos del formulario de compra en cuotas. */
export interface DatosCompraCuotas {
  tarjeta_id: string
  categoria_plantilla_id?: string | null
  descripcion: string
  /** Siempre en pesos. En dolares se recalcula con monto_original y cotizacion. */
  monto_total: number | string
  cantidad_cuotas: number | string
  fecha_compra: FechaISO
  es_monto_variable?: boolean
  primer_periodo_impacto?: Periodo | null
  moneda?: Moneda
  monto_original?: number | null
  cotizacion?: number | null
  tipo_cotizacion?: TipoCotizacionGasto | null
}

export interface ResumenTarjeta {
  limite_total: number
  comprometido: number
  disponible: number
}

/**
 * API pura para tarjetas de crédito y compras en cuotas.
 * Sin dependencias de React; todos los errores lanzan excepciones.
 */

// ============================================================================
// TARJETAS DE CRÉDITO (CRUD)
// ============================================================================

export async function obtenerTarjetas() {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('tarjetas_credito')
    .select('*')
    .order('nombre', { ascending: true })

  if (error) throw error
  return data || []
}

export async function obtenerTarjeta(tarjetaId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('tarjetas_credito')
    .select('*')
    .eq('id', tarjetaId)
    .single()

  if (error) throw error
  return data
}

export async function crearTarjeta(payload: DatosTarjeta) {
  const supabase = getSupabase()
  const nombre = payload.nombre?.trim()
  const limite_total = Number(payload.limite_total)
  const dia_cierre = parseInt(String(payload.dia_cierre), 10)
  const dia_vencimiento = parseInt(String(payload.dia_vencimiento), 10)

  if (!nombre) throw new Error('El nombre de la tarjeta es obligatorio')
  if (!Number.isFinite(limite_total) || limite_total < 0) {
    throw new Error('El límite total debe ser un número mayor o igual a 0')
  }
  if (!Number.isInteger(dia_cierre) || dia_cierre < 1 || dia_cierre > 31) {
    throw new Error('El día de cierre debe ser un entero entre 1 y 31')
  }
  if (!Number.isInteger(dia_vencimiento) || dia_vencimiento < 1 || dia_vencimiento > 31) {
    throw new Error('El día de vencimiento debe ser un entero entre 1 y 31')
  }

  const { data, error } = await supabase
    .from('tarjetas_credito')
    .insert([{ nombre, limite_total, dia_cierre, dia_vencimiento }])
    .select()
    .single()

  if (error) throw error
  return data
}

export async function actualizarTarjeta(
  tarjetaId: string,
  payload: CambiosFila<'tarjetas_credito'>,
) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('tarjetas_credito')
    .update(payload)
    .eq('id', tarjetaId)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function eliminarTarjeta(tarjetaId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('tarjetas_credito').delete().eq('id', tarjetaId)

  if (error) throw error
}

// ============================================================================
// COMPRAS EN CUOTAS (RPC y Queries)
// ============================================================================

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const RE_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/
const RE_PERIODO = /^\d{4}-\d{2}-01$/

/**
 * Valida y normaliza los datos de una compra a los tipos que esperan las
 * funciones de Postgres (uuid / numeric / integer / date).
 */
function normalizarCompra(payload: DatosCompraCuotas) {
  const enDolares = payload.moneda === 'USD'
  const monto_original = Number(payload.monto_original)
  const cotizacion = Number(payload.cotizacion)
  const tarjeta_id = payload.tarjeta_id?.trim()
  const categoria_plantilla_id = payload.categoria_plantilla_id?.trim() || null
  const descripcion = payload.descripcion?.trim()
  const monto_total = enDolares ? aPesos(monto_original, cotizacion) : Number(payload.monto_total)
  const cantidad_cuotas = parseInt(String(payload.cantidad_cuotas), 10)
  const fecha_compra = payload.fecha_compra

  if (!tarjeta_id || !RE_UUID.test(tarjeta_id)) {
    throw new Error('Seleccioná una tarjeta válida')
  }
  if (!categoria_plantilla_id || !RE_UUID.test(categoria_plantilla_id)) {
    throw new Error('Seleccioná la categoría del presupuesto donde se imputarán las cuotas')
  }
  if (!descripcion) {
    throw new Error('La descripción es obligatoria')
  }
  if (enDolares && !(monto_original > 0)) {
    throw new Error('El monto en dólares debe ser un número mayor a 0')
  }
  if (enDolares && !(cotizacion > 0)) {
    throw new Error('Cargá la cotización del dólar')
  }
  if (!Number.isFinite(monto_total) || monto_total <= 0) {
    throw new Error('El monto total debe ser un número mayor a 0')
  }
  if (!Number.isInteger(cantidad_cuotas) || cantidad_cuotas < 1) {
    throw new Error('La cantidad de cuotas debe ser un entero mayor o igual a 1')
  }
  if (!fecha_compra || !RE_FECHA_ISO.test(fecha_compra)) {
    throw new Error('La fecha de compra debe tener formato YYYY-MM-DD')
  }

  const primer_periodo_impacto = payload.primer_periodo_impacto || null
  if (primer_periodo_impacto && !RE_PERIODO.test(primer_periodo_impacto)) {
    throw new Error('El primer vencimiento debe ser el día 1 de un mes (YYYY-MM-01)')
  }

  return {
    p_tarjeta_id: tarjeta_id,
    p_descripcion: descripcion,
    p_monto_total: monto_total,
    p_cantidad_cuotas: cantidad_cuotas,
    p_fecha_compra: fecha_compra,
    p_categoria_plantilla_id: categoria_plantilla_id,
    p_es_monto_variable: Boolean(payload.es_monto_variable),
    p_primer_periodo_impacto: primer_periodo_impacto,
    // En pesos se omiten y la base usa sus valores por defecto.
    ...(enDolares && {
      p_moneda: 'USD',
      p_monto_original: monto_original,
      p_cotizacion: cotizacion,
      p_tipo_cotizacion: payload.tipo_cotizacion ?? 'manual',
    }),
  }
}

/** Registra una compra en N cuotas via RPC. */
export async function registrarCompraCuotas(payload: DatosCompraCuotas) {
  const supabase = getSupabase()
  const datos = normalizarCompra(payload)
  const { data, error } = await supabase.rpc('registrar_compra_cuotas', {
    ...datos,
    // Sin valor se omite y la base usa su default (null: lo calcula ella).
    p_primer_periodo_impacto: datos.p_primer_periodo_impacto ?? undefined,
  })

  if (error) throw error
  return data
}

/**
 * Corrige una compra ya registrada. Si cambian el monto, las cuotas o el primer
 * vencimiento, la base rehace las cuotas de los meses abiertos.
 */
export async function editarCompraCuotas(compraId: string, payload: DatosCompraCuotas) {
  const supabase = getSupabase()
  const { p_primer_periodo_impacto, ...datos } = normalizarCompra(payload)
  if (!p_primer_periodo_impacto) throw new Error('Indicá el mes del primer vencimiento')

  const { error } = await supabase.rpc('editar_compra_cuotas', {
    p_compra_cuota_id: compraId,
    ...datos,
    p_primer_periodo_impacto,
  })
  if (error) throw error
}

/** Borra una compra con todas sus cuotas (la base las elimina en cascada). */
export async function eliminarCompraCuotas(compraId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('compras_cuotas').delete().eq('id', compraId)

  if (error?.message.includes('periodo cerrado')) {
    throw new Error(
      'Esta compra tiene cuotas en un mes cerrado. Reabrí ese mes para poder borrarla.',
    )
  }
  if (error) throw error
}

export async function obtenerComprasCuotas(tarjetaId: string | null = null) {
  const supabase = getSupabase()
  let query = supabase.from('compras_cuotas').select('*')

  if (tarjetaId) {
    query = query.eq('tarjeta_id', tarjetaId)
  }

  const { data, error } = await query.order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function obtenerCompraCuota(compraId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('compras_cuotas')
    .select('*')
    .eq('id', compraId)
    .single()

  if (error) throw error
  return data
}

// ============================================================================
// MOVIMIENTOS (Cuotas)
// ============================================================================

export async function obtenerMovimientosCompraCuotas(compraId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('movimientos')
    .select(
      `
      id,
      categoria_mensual_id,
      descripcion,
      monto,
      fecha_transaccion,
      medio_pago,
      compra_cuota_id,
      numero_cuota,
      total_cuotas,
      monto_teorico,
      ajustado_manualmente,
      created_at
    `,
    )
    .eq('compra_cuota_id', compraId)
    .order('numero_cuota', { ascending: true })

  if (error) throw error
  return data || []
}

/** Todas las cuotas de una compra, tambien las de meses que todavia no se abrieron. */
export async function obtenerCuotasDetalle(compraId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('v_cuotas_detalle')
    .select('numero_cuota, periodo, monto, pagada')
    .eq('compra_cuota_id', compraId)
    .order('numero_cuota', { ascending: true })

  if (error) throw error
  return data || []
}

// ============================================================================
// CUOTAS INDIVIDUALES (Edición)
// ============================================================================

export async function actualizarCuotaIndividual(movimientoId: string, nuevoMonto: number) {
  const supabase = getSupabase()

  if (!movimientoId || nuevoMonto <= 0) {
    throw new Error('movimientoId requerido y nuevoMonto > 0')
  }

  const { error } = await supabase.rpc('actualizar_cuota_individual', {
    p_movimiento_id: movimientoId,
    p_nuevo_monto: nuevoMonto,
  })

  if (error) throw error
}

export async function recalcularCuotasPendientes(compraId: string, nuevoSaldo: number) {
  const supabase = getSupabase()

  if (!compraId || nuevoSaldo <= 0) {
    throw new Error('compraId requerido y nuevoSaldo > 0')
  }

  const { error } = await supabase.rpc('recalcular_cuotas_pendientes', {
    p_compra_cuota_id: compraId,
    p_nuevo_saldo: nuevoSaldo,
  })

  if (error) throw error
}

// ============================================================================
// VISTAS (Estado de Compras)
// ============================================================================

export async function obtenerEstadoCompraCuotas(compraId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('v_estado_compra_cuotas')
    .select('*')
    .eq('compra_cuota_id', compraId)
    .single()

  if (error) throw error
  return data
}

export async function obtenerEstadoComprasCuotas(tarjetaId: string | null = null) {
  const supabase = getSupabase()
  let query = supabase
    .from('v_estado_compra_cuotas')
    .select('*')
    .order('compra_cuota_id', { ascending: false })

  if (tarjetaId) {
    query = query.eq('tarjeta_id', tarjetaId)
  }

  const { data, error } = await query

  if (error) throw error
  return data || []
}

// ============================================================================
// LÍMITE DISPONIBLE
// ============================================================================

/**
 * Resumen de límite/comprometido/disponible de todas las tarjetas.
 * El comprometido es el monto TOTAL de cada compra hasta que sus cuotas quedan
 * saldadas (periodo cerrado), no solo la cuota liquidada del mes.
 */
export async function obtenerResumenTarjetas(): Promise<Record<string, ResumenTarjeta>> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('v_resumen_tarjetas')
    .select('tarjeta_id, limite_total, comprometido, disponible')

  if (error) throw error

  return (data || []).reduce<Record<string, ResumenTarjeta>>((acc, fila) => {
    if (!fila.tarjeta_id) return acc
    acc[fila.tarjeta_id] = {
      limite_total: Number(fila.limite_total || 0),
      comprometido: Number(fila.comprometido || 0),
      disponible: Number(fila.disponible || 0),
    }
    return acc
  }, {})
}

/**
 * F4: cargos con credito desde `desdePeriodo` (cuotas, suscripciones y gastos en
 * un pago con tarjeta), con la tarjeta ya resuelta. Los gastos con credito sin
 * tarjeta elegida quedan afuera: no se sabe en que resumen caen.
 */
export async function obtenerCargosCredito(desdePeriodo: Periodo): Promise<CargoCredito[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('movimientos')
    .select(
      `id, descripcion, monto, fecha_transaccion, tarjeta_id, compra_cuota_id, suscripcion_id,
      numero_cuota, total_cuotas,
      compras_cuotas(tarjeta_id),
      suscripciones(tarjeta_id),
      categorias_mensuales!inner(fondos_mensuales!inner(periodos_mes!inner(periodo)))`,
    )
    .eq('medio_pago', 'credito')
    .gte('categorias_mensuales.fondos_mensuales.periodos_mes.periodo', desdePeriodo)

  if (error) throw error
  const cargos: CargoCredito[] = []
  for (const m of data ?? []) {
    const tarjetaId = m.compras_cuotas?.tarjeta_id ?? m.suscripciones?.tarjeta_id ?? m.tarjeta_id
    if (!tarjetaId) continue
    cargos.push({
      id: m.id,
      tarjetaId,
      descripcion: m.descripcion,
      monto: Number(m.monto),
      fecha: m.fecha_transaccion,
      periodo: m.categorias_mensuales.fondos_mensuales.periodos_mes.periodo,
      tipo: m.compra_cuota_id ? 'cuota' : m.suscripcion_id ? 'suscripcion' : 'consumo',
      compraId: m.compra_cuota_id,
      suscripcionId: m.suscripcion_id,
      cuota: m.numero_cuota ? `${m.numero_cuota}/${m.total_cuotas}` : null,
    })
  }
  return cargos
}

/** F4: claves "tarjeta|periodo" de los resumenes marcados como pagados. */
export async function obtenerResumenesPagados(desdePeriodo: Periodo): Promise<Set<string>> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('resumenes_pagados')
    .select('tarjeta_id, periodo_pago')
    .gte('periodo_pago', desdePeriodo)
  if (error) throw error
  return new Set((data ?? []).map((r) => claveResumen(r.tarjeta_id, r.periodo_pago)))
}

/** F4: marca o desmarca un resumen como pagado. */
export async function marcarResumenPagado(
  tarjetaId: string,
  periodoPago: Periodo,
  pagado: boolean,
): Promise<void> {
  const supabase = getSupabase()
  const { error } = pagado
    ? await supabase
        .from('resumenes_pagados')
        .upsert(
          { tarjeta_id: tarjetaId, periodo_pago: periodoPago },
          { onConflict: 'tarjeta_id,periodo_pago', ignoreDuplicates: true },
        )
    : await supabase
        .from('resumenes_pagados')
        .delete()
        .eq('tarjeta_id', tarjetaId)
        .eq('periodo_pago', periodoPago)
  if (error) throw error
}
