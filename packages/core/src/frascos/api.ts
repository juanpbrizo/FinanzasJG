import type { Json } from '../database.types'
import { actualizarCotizacionesDesdeInternet, obtenerCotizaciones } from '../moneda/api'
import type { Moneda, TipoCotizacionGasto } from '../moneda/cotizaciones'
import { SIN_ASIGNAR } from '../presupuesto/moverPlata'
import { getSupabase } from '../supabase'
import type { Frasco } from './calcular'

/** Frascos en uso, en el orden en que se crearon. */
export async function obtenerFrascos(): Promise<Frasco[]> {
  const { data, error } = await getSupabase()
    .from('v_frascos')
    .select('*')
    .is('archivado_at', null)
    .order('created_at')
  if (error) throw error
  return (data ?? []).map((f) => ({
    id: f.id,
    nombre: f.nombre,
    moneda: f.moneda === 'USD' ? 'USD' : 'ARS',
    tope: f.tope === null ? null : Number(f.tope),
    fecha: f.fecha_objetivo,
    saldo: Number(f.saldo),
    aporteAutomatico: f.aporte_automatico === null ? null : Number(f.aporte_automatico),
    movimientos: Number(f.movimientos),
  }))
}

export interface DatosFrasco {
  nombre: string
  tope: number | null
  fecha: string | null
  /** null = aporte manual. */
  aporteAutomatico: number | null
}

function camposFrasco(datos: DatosFrasco) {
  const { tope, aporteAutomatico } = datos
  if (!datos.nombre.trim()) throw new Error('Falta el nombre.')
  if (tope !== null && !(tope > 0)) throw new Error('El tope tiene que ser mayor a 0.')
  if (aporteAutomatico !== null && !(aporteAutomatico > 0)) {
    throw new Error('El aporte por mes tiene que ser mayor a 0.')
  }
  return {
    nombre: datos.nombre.trim(),
    tope,
    fecha_objetivo: datos.fecha || null,
    aporte_automatico: aporteAutomatico,
  }
}

/** El nombre repetido llega como un error de la base que no se entiende. */
function errorAlGuardar(error: { code?: string; message: string }) {
  return error.code === '23505' ? new Error('Ya tenés un frasco con ese nombre.') : error
}

export async function crearFrasco(datos: DatosFrasco & { moneda: Moneda; saldoInicial: number }) {
  if (datos.tope === null) throw new Error('Poné hasta cuánto querés juntar.')
  if (!(datos.saldoInicial >= 0)) throw new Error('Revisá lo que ya tenías ahorrado.')
  const { error } = await getSupabase()
    .from('frascos')
    .insert({ ...camposFrasco(datos), moneda: datos.moneda, saldo_inicial: datos.saldoInicial })
  if (error) throw errorAlGuardar(error)
}

export async function actualizarFrasco(id: string, datos: DatosFrasco) {
  const { error } = await getSupabase().from('frascos').update(camposFrasco(datos)).eq('id', id)
  if (error) throw errorAlGuardar(error)
}

/** Borra un frasco vacío. Si tuvo movimientos se archiva, para no cambiar los meses. */
export async function eliminarFrasco(id: string) {
  const { error } = await getSupabase().rpc('eliminar_frasco', { p_id: id })
  if (error) throw error
}

export interface DatosPase {
  frasco: Pick<Frasco, 'id' | 'moneda' | 'tope'>
  periodoId: string
  sentido: 'guardar' | 'sacar'
  /** En la moneda del frasco. */
  monto: number
  /** SIN_ASIGNAR o el id de un fondo del mes. Solo al guardar. */
  origenId?: string
  cotizacion?: number
  tipoCotizacion?: TipoCotizacionGasto
  nota?: string
  /** Sube el tope antes de guardar. */
  topeNuevo?: number
}

/** Guarda o saca plata de un frasco. */
export async function moverPlataFrasco(pase: DatosPase) {
  const supabase = getSupabase()
  const { frasco } = pase
  const enDolares = frasco.moneda === 'USD'
  if (pase.topeNuevo) {
    const { error } = await supabase
      .from('frascos')
      .update({ tope: pase.topeNuevo })
      .eq('id', frasco.id)
    if (error) throw error
  }
  const { error } = await supabase.rpc('mover_plata_frasco', {
    p_frasco_id: frasco.id,
    p_periodo_id: pase.periodoId,
    p_monto: pase.sentido === 'sacar' ? -pase.monto : pase.monto,
    p_fondo_id:
      pase.sentido === 'guardar' && pase.origenId !== SIN_ASIGNAR ? pase.origenId : undefined,
    p_cotizacion: enDolares ? pase.cotizacion : undefined,
    p_tipo_cotizacion: enDolares ? pase.tipoCotizacion : undefined,
    p_nota: pase.nota?.trim() || undefined,
  })
  if (error) {
    // El pase no se hizo: el tope vuelve a ser el que era.
    if (pase.topeNuevo) {
      await supabase.from('frascos').update({ tope: frasco.tope }).eq('id', frasco.id)
    }
    throw error
  }
}

export interface MovimientoFrasco {
  id: string
  fecha: string
  /** En la moneda del frasco: positivo si se guardo, negativo si se saco. */
  monto: number
  titulo: string
  nota: string | null
  /** Se puede deshacer: el mes sigue abierto y no es lo que vino de la conversion. */
  sePuedeBorrar: boolean
}

export async function obtenerMovimientosFrasco(frascoId: string): Promise<MovimientoFrasco[]> {
  const { data, error } = await getSupabase()
    .from('plata_apartada')
    .select('*, fondos_mensuales(nombre), periodos_mes(estado)')
    .eq('frasco_id', frascoId)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return (data ?? []).map((m) => {
    const monto = Number(m.monto_original ?? m.monto)
    const titulo =
      m.origen === 'conversion'
        ? 'Saldo del fondo'
        : m.origen === 'automatico'
          ? 'Aporte automático'
          : monto < 0
            ? 'Sacaste'
            : m.fondos_mensuales
              ? `Guardaste desde ${m.fondos_mensuales.nombre}`
              : 'Guardaste'
    return {
      id: m.id,
      fecha: m.fecha,
      monto,
      titulo,
      nota: m.nota,
      sePuedeBorrar: m.origen !== 'conversion' && m.periodos_mes?.estado !== 'cerrado',
    }
  })
}

export async function borrarMovimientoFrasco(id: string) {
  const { error } = await getSupabase().rpc('borrar_movimiento_frasco', { p_id: id })
  if (error) throw error
}

export interface AportePendiente {
  frascoId: string
  periodoId: string
  monto: number
  motivo: string
}

/** Aportes automáticos que no se pudieron hacer al armar ese mes. */
export async function obtenerAportesPendientes(periodoId: string): Promise<AportePendiente[]> {
  const { data, error } = await getSupabase()
    .from('aportes_pendientes')
    .select('*')
    .eq('periodo_id', periodoId)
    .order('created_at')
  if (error) throw error
  return (data ?? []).map((a) => ({
    frascoId: a.frasco_id,
    periodoId: a.periodo_id,
    monto: Number(a.monto),
    motivo: a.motivo,
  }))
}

export async function descartarAporte(aporte: Pick<AportePendiente, 'frascoId' | 'periodoId'>) {
  const { error } = await getSupabase()
    .from('aportes_pendientes')
    .delete()
    .eq('frasco_id', aporte.frascoId)
    .eq('periodo_id', aporte.periodoId)
  if (error) throw error
}

/** Fondos de ahorro que todavía no se pasaron a frascos. */
export async function obtenerFondosPorConvertir() {
  const { data, error } = await getSupabase().rpc('fondos_por_convertir')
  if (error) throw error
  return (data ?? []).map((f) => ({
    ...f,
    saldo: Number(f.saldo),
    tope: f.tope === null ? null : Number(f.tope),
    aporte: f.aporte === null ? null : Number(f.aporte),
    cargos: f.cargos ?? [],
  }))
}
export type FondoPorConvertir = Awaited<ReturnType<typeof obtenerFondosPorConvertir>>[number]

export interface ResultadoConversion {
  periodo: string | null
  disponible_antes: number
  disponible_despues: number
  sin_asignar_antes: number
  sin_asignar_despues: number
  fondos: { plantilla_id: string; nombre: string; saldo: number; descontado: number }[]
}

/** Pasa los fondos de ahorro a frascos. Con `simular` devuelve los números sin guardar. */
export async function convertirFondos(
  fondos: Pick<FondoPorConvertir, 'plantilla_id' | 'saldo' | 'tope' | 'fecha' | 'aporte'>[],
  simular: boolean,
) {
  const { data, error } = await getSupabase().rpc('convertir_fondos_ahorro', {
    p_fondos: fondos.map(({ plantilla_id, saldo, tope, fecha, aporte }) => ({
      plantilla_id,
      saldo,
      tope,
      fecha,
      aporte,
    })) as Json,
    p_simular: simular,
  })
  if (error) throw error
  return data as unknown as ResultadoConversion
}

const UN_DIA = 1000 * 60 * 60 * 24

/**
 * Al armar el mes, los aportes automáticos en dólares usan la cotización guardada:
 * si es vieja se busca la de hoy. Si no se puede, el aporte queda pendiente.
 */
export async function prepararAportesEnDolares() {
  try {
    const supabase = getSupabase()
    const respuestas = await Promise.all(
      (['frascos', 'inversiones'] as const).map((tabla) =>
        supabase
          .from(tabla)
          .select('id')
          .eq('moneda', 'USD')
          .is('archivado_at', null)
          .not('aporte_automatico', 'is', null)
          .limit(1),
      ),
    )
    if (!respuestas.some(({ data }) => data?.length)) return
    const { mep } = await obtenerCotizaciones()
    if (mep && Date.now() - Date.parse(mep.actualizado) < UN_DIA) return
    await actualizarCotizacionesDesdeInternet()
  } catch {
    // Armar el mes no depende de esto.
  }
}
