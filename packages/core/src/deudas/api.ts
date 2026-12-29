import type { Moneda, TipoCotizacionGasto } from '../moneda/cotizaciones'
import {
  actualizarFondoPlantilla,
  crearFondoPlantilla,
  eliminarFondoPlantilla,
} from '../presupuesto/api'
import { SIN_ASIGNAR } from '../presupuesto/moverPlata'
import { getSupabase } from '../supabase'
import type { NuevaFila } from '../tipos'
import type { Deuda } from './calcular'

/** Deudas en uso, en el orden en que se cargaron. */
export async function obtenerDeudas(): Promise<Deuda[]> {
  const { data, error } = await getSupabase()
    .from('v_deudas')
    .select('*')
    .is('archivado_at', null)
    .order('created_at')
  if (error) throw error
  return (data ?? []).map((d) => ({
    id: d.id,
    nombre: d.nombre,
    moneda: d.moneda === 'USD' ? 'USD' : 'ARS',
    saldo: Number(d.saldo),
    pagado: Number(d.pagado),
    fondoPlantillaId: d.fondo_plantilla_id,
  }))
}

export interface DatosDeuda {
  nombre: string
  moneda: Moneda
  /** Lo que se debe hoy, en la moneda de la deuda. */
  monto: number
  fondoPlantillaId?: string | null
}

function validarDeuda(datos: Pick<DatosDeuda, 'nombre' | 'monto'>) {
  if (!datos.nombre.trim()) throw new Error('Falta el nombre.')
  if (!(datos.monto > 0)) throw new Error('Poné cuánto debés hoy.')
}

/** El nombre repetido llega como un error de la base que no se entiende. */
function errorAlGuardar(error: { code?: string; message: string }) {
  if (error.code !== '23505') return error
  return new Error(
    error.message.includes('deudas_fondo_uq')
      ? 'Ese fondo ya tiene una deuda cargada.'
      : 'Ya tenés una deuda con ese nombre.',
  )
}

export async function crearDeuda(datos: DatosDeuda) {
  validarDeuda(datos)
  const { error } = await getSupabase()
    .from('deudas')
    .insert({
      nombre: datos.nombre.trim(),
      moneda: datos.moneda,
      monto_inicial: datos.monto,
      fondo_plantilla_id: datos.fondoPlantillaId ?? null,
    })
  if (error) throw errorAlGuardar(error)
}

/** Guarda un fondo de deuda de la plantilla junto con lo que se debe. */
export async function guardarFondoConDeuda({
  fondoId,
  fondo,
  deuda,
}: {
  /** Sin id se crea un fondo nuevo. */
  fondoId?: string
  fondo: NuevaFila<'fondos_plantilla'>
  deuda: Pick<DatosDeuda, 'moneda' | 'monto'>
}) {
  validarDeuda({ nombre: fondo.nombre, monto: deuda.monto })
  const guardado = fondoId
    ? await actualizarFondoPlantilla(fondoId, fondo)
    : await crearFondoPlantilla(fondo)
  try {
    await crearDeuda({ ...deuda, nombre: fondo.nombre, fondoPlantillaId: guardado.id })
  } catch (e) {
    // Que no quede un fondo nuevo sin su deuda: al reintentar se repetiria.
    if (!fondoId) await eliminarFondoPlantilla(guardado.id)
    throw e
  }
}

export async function renombrarDeuda(id: string, nombre: string) {
  if (!nombre.trim()) throw new Error('Falta el nombre.')
  const { error } = await getSupabase()
    .from('deudas')
    .update({ nombre: nombre.trim() })
    .eq('id', id)
  if (error) throw errorAlGuardar(error)
}

/** Deja la deuda en el saldo indicado (intereses, refinanciacion). */
export async function corregirDeuda(id: string, saldo: number, nota?: string) {
  if (!(saldo >= 0)) throw new Error('Revisá cuánto debés hoy.')
  const { error } = await getSupabase().rpc('corregir_deuda', {
    p_deuda_id: id,
    p_saldo: saldo,
    p_nota: nota?.trim() || undefined,
  })
  if (error) throw error
}

/** Borra la deuda. Si tuvo pagos se archiva, para no cambiar los meses. */
export async function eliminarDeuda(id: string) {
  const { error } = await getSupabase().rpc('eliminar_deuda', { p_id: id })
  if (error) throw error
}

export interface DatosPago {
  deuda: Pick<Deuda, 'id' | 'moneda'>
  periodoId: string
  /** En la moneda de la deuda. */
  monto: number
  /** SIN_ASIGNAR o el id de un fondo del mes. */
  origenId: string
  cotizacion?: number
  tipoCotizacion?: TipoCotizacionGasto
  /** Cuenta de la que salio la plata (opcional). */
  cuentaId?: string
  nota?: string
}

export async function pagarDeuda(pago: DatosPago) {
  const enDolares = pago.deuda.moneda === 'USD'
  const { error } = await getSupabase().rpc('pagar_deuda', {
    p_deuda_id: pago.deuda.id,
    p_periodo_id: pago.periodoId,
    p_monto: pago.monto,
    p_fondo_id: pago.origenId === SIN_ASIGNAR ? undefined : pago.origenId,
    p_cotizacion: enDolares ? pago.cotizacion : undefined,
    p_tipo_cotizacion: enDolares ? pago.tipoCotizacion : undefined,
    p_cuenta_id: pago.cuentaId || undefined,
    p_nota: pago.nota?.trim() || undefined,
  })
  if (error) throw error
}

export interface MovimientoDeuda {
  id: string
  fecha: string
  /** En la moneda de la deuda: negativo si la baja, positivo si la sube. */
  monto: number
  /** Lo que salio en pesos, si la deuda es en dolares. */
  pesos: number | null
  titulo: string
  nota: string | null
  /** Es un pago de un mes que sigue abierto. */
  sePuedeBorrar: boolean
}

/** Pagos y correcciones de una deuda, lo mas nuevo primero. */
export async function obtenerMovimientosDeuda(deudaId: string): Promise<MovimientoDeuda[]> {
  const supabase = getSupabase()
  const [pagos, correcciones] = await Promise.all([
    supabase
      .from('plata_apartada')
      .select('*, fondos_mensuales(nombre), periodos_mes(estado)')
      .eq('deuda_id', deudaId)
      .order('fecha', { ascending: false })
      .limit(200),
    supabase
      .from('correcciones_deuda')
      .select('*')
      .eq('deuda_id', deudaId)
      .order('fecha', { ascending: false })
      .limit(200),
  ])
  if (pagos.error) throw pagos.error
  if (correcciones.error) throw correcciones.error

  const filas = [
    ...pagos.data.map((p) => ({
      id: p.id,
      fecha: p.fecha,
      creado: p.created_at,
      monto: -Number(p.monto_original ?? p.monto),
      pesos: p.moneda === 'USD' ? Number(p.monto) : null,
      titulo: p.fondos_mensuales ? `Pagaste desde ${p.fondos_mensuales.nombre}` : 'Pagaste',
      nota: p.nota,
      sePuedeBorrar: p.periodos_mes?.estado !== 'cerrado',
    })),
    ...correcciones.data.map((c) => ({
      id: c.id,
      fecha: c.fecha,
      creado: c.created_at,
      monto: Number(c.monto),
      pesos: null,
      titulo: 'Corregiste el saldo',
      nota: c.nota,
      sePuedeBorrar: false,
    })),
  ]
  return filas
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado.localeCompare(a.creado))
    .map(({ creado: _creado, ...fila }) => fila)
}

export async function borrarPagoDeuda(id: string) {
  const { error } = await getSupabase().rpc('borrar_pago_deuda', { p_id: id })
  if (error) throw error
}
