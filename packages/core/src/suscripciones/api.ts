import { getSupabase } from '../supabase'
import type { CambiosFila, Enum } from '../tipos'

export type Frecuencia = Enum<'frecuencia_suscripcion'>

const FRECUENCIAS: readonly string[] = ['MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL']

function esFrecuencia(valor: string | undefined): valor is Frecuencia {
  return valor !== undefined && FRECUENCIAS.includes(valor)
}

/** Datos del formulario de suscripcion (los numeros pueden venir como texto). */
export interface DatosSuscripcion {
  nombre: string
  monto: number | string
  tarjeta_id: string
  categoria_plantilla_id?: string | null
  frecuencia: string
  mes_cobro_anual?: number | string | null
  dia_vencimiento: number | string
  activa?: boolean
  /** F1: moneda del monto. Las de USD se pasan a pesos al liquidar cada mes. */
  moneda?: 'ARS' | 'USD'
}

/**
 * API para gestionar suscripciones recurrentes.
 * Sin dependencias de React; todos los errores lanzan excepciones.
 */

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// ============================================================================
// CRUD: SUSCRIPCIONES
// ============================================================================

export async function obtenerSuscripciones() {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('suscripciones')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function obtenerSuscripcionesPorTarjeta(tarjetaId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('suscripciones')
    .select('*')
    .eq('tarjeta_id', tarjetaId)
    .order('nombre', { ascending: true })

  if (error) throw error
  return data || []
}

export async function obtenerSuscripcion(suscripcionId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('suscripciones')
    .select('*')
    .eq('id', suscripcionId)
    .single()

  if (error) throw error
  return data
}

export async function crearSuscripcion(payload: DatosSuscripcion) {
  const supabase = getSupabase()

  const nombre = payload.nombre?.trim()
  const monto = Number(payload.monto)
  const tarjeta_id = payload.tarjeta_id?.trim()
  const categoria_plantilla_id = payload.categoria_plantilla_id?.trim()
    ? payload.categoria_plantilla_id.trim()
    : null
  const frecuencia = payload.frecuencia?.toUpperCase()
  const mes_cobro_anual = payload.mes_cobro_anual
    ? parseInt(String(payload.mes_cobro_anual), 10)
    : null
  const dia_vencimiento = parseInt(String(payload.dia_vencimiento), 10)

  if (!nombre) throw new Error('El nombre de la suscripción es obligatorio')
  if (!categoria_plantilla_id || !RE_UUID.test(categoria_plantilla_id)) {
    throw new Error('Elegí la categoría del presupuesto donde se cobrará la suscripción')
  }
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new Error('El monto debe ser un número mayor a 0')
  }
  if (!tarjeta_id || !RE_UUID.test(tarjeta_id)) {
    throw new Error('Seleccioná una tarjeta válida')
  }
  if (!esFrecuencia(frecuencia)) {
    throw new Error('Frecuencia inválida')
  }
  if (frecuencia === 'ANUAL' && (!mes_cobro_anual || mes_cobro_anual < 1 || mes_cobro_anual > 12)) {
    throw new Error('Las suscripciones anuales requieren un mes de cobro (1-12)')
  }
  if (!Number.isInteger(dia_vencimiento) || dia_vencimiento < 1 || dia_vencimiento > 31) {
    throw new Error('El día de vencimiento debe ser un entero entre 1 y 31')
  }

  const { data, error } = await supabase
    .from('suscripciones')
    .insert([
      {
        nombre,
        monto,
        tarjeta_id,
        categoria_plantilla_id,
        frecuencia,
        mes_cobro_anual: frecuencia === 'ANUAL' ? mes_cobro_anual : null,
        dia_vencimiento,
        moneda: payload.moneda === 'USD' ? 'USD' : 'ARS',
      },
    ])
    .select()
    .single()

  if (error) throw error
  return data
}

export async function actualizarSuscripcion(
  suscripcionId: string,
  payload: Partial<DatosSuscripcion>,
) {
  const supabase = getSupabase()

  const update: CambiosFila<'suscripciones'> = {}

  if ('nombre' in payload) {
    const nombre = payload.nombre?.trim()
    if (!nombre) throw new Error('El nombre no puede estar vacío')
    update.nombre = nombre
  }

  if ('monto' in payload) {
    const monto = Number(payload.monto)
    if (!Number.isFinite(monto) || monto <= 0) {
      throw new Error('El monto debe ser un número mayor a 0')
    }
    update.monto = monto
  }

  if ('dia_vencimiento' in payload) {
    const dia = parseInt(String(payload.dia_vencimiento), 10)
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
      throw new Error('El día debe ser un entero entre 1 y 31')
    }
    update.dia_vencimiento = dia
  }

  if ('activa' in payload) {
    update.activa = Boolean(payload.activa)
  }

  if ('moneda' in payload) {
    update.moneda = payload.moneda === 'USD' ? 'USD' : 'ARS'
  }

  if ('tarjeta_id' in payload) {
    const tarjeta_id = payload.tarjeta_id?.trim()
    if (!tarjeta_id || !RE_UUID.test(tarjeta_id)) {
      throw new Error('Seleccioná una tarjeta válida')
    }
    update.tarjeta_id = tarjeta_id
  }

  if ('categoria_plantilla_id' in payload) {
    const categoria_plantilla_id = payload.categoria_plantilla_id?.trim() || null
    // Sin categoría la suscripción nunca se cobra en ningún mes.
    if (!categoria_plantilla_id || !RE_UUID.test(categoria_plantilla_id)) {
      throw new Error('Elegí la categoría del presupuesto donde se cobrará la suscripción')
    }
    update.categoria_plantilla_id = categoria_plantilla_id
  }

  if ('frecuencia' in payload) {
    const frecuencia = payload.frecuencia?.toUpperCase()
    if (!esFrecuencia(frecuencia)) {
      throw new Error('Frecuencia inválida')
    }
    update.frecuencia = frecuencia

    if ('mes_cobro_anual' in payload) {
      const mes = payload.mes_cobro_anual ? parseInt(String(payload.mes_cobro_anual), 10) : null
      if (frecuencia === 'ANUAL' && (!mes || mes < 1 || mes > 12)) {
        throw new Error('Las suscripciones anuales requieren un mes de cobro válido')
      }
      update.mes_cobro_anual = mes
    }
  }

  const { data, error } = await supabase
    .from('suscripciones')
    .update(update)
    .eq('id', suscripcionId)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function desactivarSuscripcion(suscripcionId: string) {
  return actualizarSuscripcion(suscripcionId, { activa: false })
}

export async function eliminarSuscripcion(suscripcionId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('suscripciones').delete().eq('id', suscripcionId)

  if (error) throw error
}
