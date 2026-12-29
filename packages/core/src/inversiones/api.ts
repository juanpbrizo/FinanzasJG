import type { Json } from '../database.types'
import type { Moneda, TipoCotizacionGasto } from '../moneda/cotizaciones'
import { SIN_ASIGNAR } from '../presupuesto/moverPlata'
import { getSupabase } from '../supabase'
import type { Capitalizacion, Flujo, Inversion, Valuacion } from './calcular'

/** Inversiones en uso, en el orden en que se crearon. */
export async function obtenerInversiones(): Promise<Inversion[]> {
  const { data, error } = await getSupabase()
    .from('v_inversiones')
    .select('*')
    .is('archivado_at', null)
    .order('created_at')
  if (error) throw error
  return (data ?? []).map((i) => ({
    id: i.id,
    nombre: i.nombre,
    moneda: i.moneda === 'USD' ? 'USD' : 'ARS',
    tna: Number(i.tna_estimada),
    capitalizacion: i.capitalizacion_meses as Capitalizacion,
    capitalInicial: Number(i.capital_inicial),
    fechaInicio: i.fecha_inicio,
    aporteAutomatico: i.aporte_automatico === null ? null : Number(i.aporte_automatico),
    capital: Number(i.capital),
    movimientos: Number(i.movimientos),
    fechaAjuste: i.fecha_ajuste,
  }))
}

export interface DatosInversion {
  nombre: string
  tna: number
  capitalizacion: Capitalizacion
  /** null = aporte manual. */
  aporteAutomatico: number | null
}

function camposInversion(datos: DatosInversion) {
  const { tna, aporteAutomatico } = datos
  if (!datos.nombre.trim()) throw new Error('Falta el nombre.')
  if (!(tna >= 0 && tna <= 1000)) throw new Error('La TNA tiene que estar entre 0 y 1000 %.')
  if (aporteAutomatico !== null && !(aporteAutomatico > 0)) {
    throw new Error('El aporte por mes tiene que ser mayor a 0.')
  }
  return {
    nombre: datos.nombre.trim(),
    tna_estimada: tna,
    capitalizacion_meses: datos.capitalizacion,
    aporte_automatico: aporteAutomatico,
  }
}

/** El nombre repetido llega como un error de la base que no se entiende. */
function errorAlGuardar(error: { code?: string; message: string }) {
  return error.code === '23505' ? new Error('Ya tenés una inversión con ese nombre.') : error
}

/** Devuelve el id, para poder invertir enseguida. */
export async function crearInversion(
  datos: DatosInversion & { moneda: Moneda; capitalInicial: number; fechaInicio: string },
): Promise<string> {
  if (!(datos.capitalInicial >= 0)) throw new Error('Revisá lo que ya tenías invertido.')
  const { data, error } = await getSupabase()
    .from('inversiones')
    .insert({
      ...camposInversion(datos),
      moneda: datos.moneda,
      capital_inicial: datos.capitalInicial,
      fecha_inicio: datos.fechaInicio,
    })
    .select('id')
    .single()
  if (error) throw errorAlGuardar(error)
  return data.id
}

export async function actualizarInversion(id: string, datos: DatosInversion) {
  const { error } = await getSupabase()
    .from('inversiones')
    .update(camposInversion(datos))
    .eq('id', id)
  if (error) throw errorAlGuardar(error)
}

/** Borra una inversión sin plata. Si tuvo movimientos se archiva, para no cambiar los meses. */
export async function eliminarInversion(id: string) {
  const { error } = await getSupabase().rpc('eliminar_inversion', { p_id: id })
  if (error) throw error
}

export interface DatosInvertir {
  inversion: Pick<Inversion, 'id' | 'moneda'>
  periodoId: string
  sentido: 'invertir' | 'retirar'
  /** En la moneda de la inversión. */
  monto: number
  fecha: string
  /** SIN_ASIGNAR o el id de un fondo del mes. Solo al invertir. */
  origenId?: string
  cotizacion?: number
  tipoCotizacion?: TipoCotizacionGasto
  nota?: string
}

/** Pone o retira plata de una inversión. */
export async function moverPlataInversion(datos: DatosInvertir) {
  const enDolares = datos.inversion.moneda === 'USD'
  const invertir = datos.sentido === 'invertir'
  const { error } = await getSupabase().rpc('mover_plata_inversion', {
    p_inversion_id: datos.inversion.id,
    p_periodo_id: datos.periodoId,
    p_monto: invertir ? datos.monto : -datos.monto,
    p_fondo_id: invertir && datos.origenId !== SIN_ASIGNAR ? datos.origenId : undefined,
    p_cotizacion: enDolares ? datos.cotizacion : undefined,
    p_tipo_cotizacion: enDolares ? datos.tipoCotizacion : undefined,
    p_nota: datos.nota?.trim() || undefined,
    p_fecha: datos.fecha,
  })
  if (error) throw error
}

export interface MovimientoInversion extends Flujo {
  id: string
  tipo: 'movimiento'
  titulo: string
  nota: string | null
  /** El mes sigue abierto, no vino de la conversión y no hay un ajuste después. */
  sePuedeBorrar: boolean
}
export interface AjusteInversion extends Valuacion {
  id: string
  tipo: 'ajuste'
  nota: string | null
}

/** Todo lo que pasó con una inversión, lo más nuevo primero. */
export async function obtenerHistoriaInversion(inversionId: string) {
  const supabase = getSupabase()
  const [plata, ajustes] = await Promise.all([
    supabase
      .from('plata_apartada')
      .select('*, fondos_mensuales(nombre), periodos_mes(estado)')
      .eq('inversion_id', inversionId)
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('ajustes_inversion')
      .select('*')
      .eq('inversion_id', inversionId)
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false }),
  ])
  if (plata.error) throw plata.error
  if (ajustes.error) throw ajustes.error

  const ultimo = ajustes.data[0]
  const flujos = plata.data.map((m): MovimientoInversion => {
    const monto = Number(m.monto_original ?? m.monto)
    const antesDelAjuste =
      !!ultimo &&
      (m.fecha < ultimo.fecha ||
        (m.fecha === ultimo.fecha && Date.parse(m.created_at) <= Date.parse(ultimo.created_at)))
    return {
      id: m.id,
      tipo: 'movimiento',
      fecha: m.fecha,
      creado: m.created_at,
      monto,
      titulo:
        m.origen === 'conversion'
          ? 'Saldo del fondo'
          : m.origen === 'automatico'
            ? 'Aporte automático'
            : monto < 0
              ? 'Retiraste'
              : m.fondos_mensuales
                ? `Invertiste desde ${m.fondos_mensuales.nombre}`
                : 'Invertiste',
      nota: m.nota,
      sePuedeBorrar:
        !antesDelAjuste && m.origen !== 'conversion' && m.periodos_mes?.estado !== 'cerrado',
    }
  })
  return {
    flujos,
    ajustes: ajustes.data.map((a): AjusteInversion => ({
      id: a.id,
      tipo: 'ajuste',
      fecha: a.fecha,
      creado: a.created_at,
      capital: Number(a.capital),
      nota: a.nota,
    })),
  }
}
export type HistoriaInversion = Awaited<ReturnType<typeof obtenerHistoriaInversion>>

export async function borrarMovimientoInversion(id: string) {
  const { error } = await getSupabase().rpc('borrar_movimiento_inversion', { p_id: id })
  if (error) throw error
}

/** Anota cuánto vale hoy. No mueve plata del mes. */
export async function ajustarInversion(datos: {
  inversionId: string
  capital: number
  fecha: string
  nota?: string
}) {
  if (!(datos.capital >= 0)) throw new Error('Escribí cuánto tenés hoy.')
  const { error } = await getSupabase().rpc('ajustar_inversion', {
    p_inversion_id: datos.inversionId,
    p_capital: datos.capital,
    p_fecha: datos.fecha,
    p_nota: datos.nota?.trim() || undefined,
  })
  if (error) throw error
}

export async function borrarAjusteInversion(id: string) {
  const { error } = await getSupabase().rpc('borrar_ajuste_inversion', { p_id: id })
  if (error) throw error
}

/** Aportes automáticos que no se pudieron hacer al armar ese mes. */
export async function obtenerAportesPendientesInversion(periodoId: string) {
  const { data, error } = await getSupabase()
    .from('aportes_pendientes_inversion')
    .select('*')
    .eq('periodo_id', periodoId)
    .order('created_at')
  if (error) throw error
  return (data ?? []).map((a) => ({
    inversionId: a.inversion_id,
    periodoId: a.periodo_id,
    monto: Number(a.monto),
    motivo: a.motivo,
  }))
}

export async function descartarAporteInversion(aporte: { inversionId: string; periodoId: string }) {
  const { error } = await getSupabase()
    .from('aportes_pendientes_inversion')
    .delete()
    .eq('inversion_id', aporte.inversionId)
    .eq('periodo_id', aporte.periodoId)
  if (error) throw error
}

/** Fondos de inversión que todavía no se pasaron a la sección nueva. */
export async function obtenerFondosInversionPorConvertir() {
  const { data, error } = await getSupabase().rpc('fondos_inversion_por_convertir')
  if (error) throw error
  return (data ?? []).map((f) => ({
    ...f,
    saldo: Number(f.saldo),
    aporte: f.aporte === null ? null : Number(f.aporte),
    cargos: f.cargos ?? [],
  }))
}
export type FondoInversionPorConvertir = Awaited<
  ReturnType<typeof obtenerFondosInversionPorConvertir>
>[number]

export interface FondoAConvertir {
  plantilla_id: string
  saldo: number
  tna: number | null
  capitalizacion: Capitalizacion
  aporte: number | null
}

/** Pasa los fondos a inversiones. Con `simular` devuelve los números sin guardar. */
export async function convertirFondosInversion(fondos: FondoAConvertir[], simular: boolean) {
  if (fondos.some((f) => f.tna === null || !(f.tna >= 0 && f.tna <= 1000))) {
    throw new Error('Poné la TNA estimada de cada fondo, entre 0 y 1000 %.')
  }
  const { data, error } = await getSupabase().rpc('convertir_fondos_inversion', {
    p_fondos: fondos as unknown as Json,
    p_simular: simular,
  })
  if (error) throw error
  return data as unknown as {
    periodo: string | null
    disponible_antes: number
    disponible_despues: number
    sin_asignar_antes: number
    sin_asignar_despues: number
    fondos: { plantilla_id: string; nombre: string; saldo: number; descontado: number }[]
  }
}
