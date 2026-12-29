import { periodoActual } from '../formatters'
import { actualizarCotizacionesDesdeInternet, obtenerCotizaciones } from '../moneda/api'
import type { Moneda } from '../moneda/cotizaciones'
import { getSupabase } from '../supabase'
import { montoVigente, type MedioServicio, type Servicio } from './calcular'

const UN_DIA = 86_400_000

/** Servicios en uso con su historial de montos. */
export async function obtenerServicios(): Promise<Servicio[]> {
  const { data, error } = await getSupabase()
    .from('servicios_fijos')
    .select('*, servicios_montos(desde, monto, moneda)')
    .is('archivado_at', null)
    .order('nombre')
  if (error) throw error
  return (data ?? []).map((s) => ({
    id: s.id,
    nombre: s.nombre,
    dia: s.dia_cobro,
    medioPago: s.medio_pago as MedioServicio,
    cuentaId: s.cuenta_id,
    categoriaId: s.categoria_plantilla_id,
    activo: s.activo,
    montos: s.servicios_montos
      .map((m) => ({
        desde: m.desde,
        monto: Number(m.monto),
        moneda: (m.moneda === 'USD' ? 'USD' : 'ARS') as Moneda,
      }))
      .sort((a, b) => a.desde.localeCompare(b.desde)),
  }))
}

export interface DatosServicio {
  nombre: string
  dia: number
  medioPago: MedioServicio
  cuentaId: string | null
  categoriaId: string | null
}

export interface DatosMonto {
  monto: number
  moneda: Moneda
  /** Primer mes en que vale. */
  desde: string
}

function validarDatos(datos: DatosServicio) {
  if (!datos.nombre.trim()) throw new Error('Falta el nombre.')
  if (!Number.isInteger(datos.dia) || datos.dia < 1 || datos.dia > 31) {
    throw new Error('El día tiene que ser un número entre 1 y 31.')
  }
}

function validarMonto({ monto }: DatosMonto) {
  if (!(monto > 0)) throw new Error('El monto debe ser mayor a 0.')
}

/** El nombre repetido llega como un error de la base que no se entiende. */
function errorAlGuardar(error: { code?: string; message: string }) {
  return error.code === '23505' ? new Error('Ya tenés un servicio con ese nombre.') : error
}

/** Si la cotización tiene más de un día trata de actualizarla. Nunca falla. */
async function refrescarCotizacion() {
  try {
    const { oficial } = await obtenerCotizaciones()
    if (oficial && Date.now() - Date.parse(oficial.actualizado) < UN_DIA) return
    await actualizarCotizacionesDesdeInternet()
  } catch {
    // Se usa la última guardada.
  }
}

/** Crea el servicio. Si el mes ya está armado, se descuenta en el momento. */
export async function crearServicio(datos: DatosServicio & DatosMonto) {
  validarDatos(datos)
  validarMonto(datos)
  if (datos.moneda === 'USD') await refrescarCotizacion()
  const { error } = await getSupabase().rpc('crear_servicio', {
    p_nombre: datos.nombre.trim(),
    p_monto: datos.monto,
    p_moneda: datos.moneda,
    p_desde: datos.desde,
    p_dia_cobro: datos.dia,
    p_medio_pago: datos.medioPago,
    p_cuenta_id: datos.cuentaId ?? undefined,
    p_categoria_plantilla_id: datos.categoriaId ?? undefined,
  })
  if (error) throw errorAlGuardar(error)
}

/** Todo menos el monto. Vale para los próximos cobros. */
export async function actualizarServicio(id: string, datos: DatosServicio) {
  validarDatos(datos)
  const { error } = await getSupabase()
    .from('servicios_fijos')
    .update({
      nombre: datos.nombre.trim(),
      dia_cobro: datos.dia,
      medio_pago: datos.medioPago,
      cuenta_id: datos.cuentaId,
      categoria_plantilla_id: datos.categoriaId,
    })
    .eq('id', id)
  if (error) throw errorAlGuardar(error)
}

export async function pausarServicio(id: string, activo: boolean) {
  const { error } = await getSupabase().from('servicios_fijos').update({ activo }).eq('id', id)
  if (error) throw error
}

export async function cambiarMontoServicio(id: string, datos: DatosMonto) {
  validarMonto(datos)
  if (datos.moneda === 'USD') await refrescarCotizacion()
  const { error } = await getSupabase().rpc('cambiar_monto_servicio', {
    p_servicio_id: id,
    p_monto: datos.monto,
    p_moneda: datos.moneda,
    p_desde: datos.desde,
  })
  if (error) throw error
}

/** Cancela un cambio de monto que todavía no empezó. */
export async function cancelarCambioServicio(id: string, desde: string) {
  const { error } = await getSupabase().rpc('cancelar_cambio_servicio', {
    p_servicio_id: id,
    p_desde: desde,
  })
  if (error) throw error
}

/** Deja de cobrarlo. Los cobros ya hechos quedan. */
export async function eliminarServicio(id: string) {
  const { error } = await getSupabase().rpc('eliminar_servicio', { p_servicio_id: id })
  if (error) throw error
}

/** Antes de armar el mes: cotización al día si hay servicios en dólares. Nunca falla. */
export async function prepararServiciosEnDolares(periodo: string = periodoActual()) {
  try {
    const servicios = await obtenerServicios()
    if (servicios.some((s) => s.activo && montoVigente(s, periodo)?.moneda === 'USD')) {
      await refrescarCotizacion()
    }
  } catch {
    // Armar el mes no depende de esto.
  }
}
