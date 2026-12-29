import { getSupabase } from '../supabase'
import type { CambiosFila, FechaISO, MedioPago, NuevaFila, Periodo } from '../tipos'
import { aPesos, type Moneda, type TipoCotizacionGasto } from '../moneda/cotizaciones'
import { prepararAportesEnDolares } from '../frascos/api'
import { gastoDelFondo } from './estadoFondo'
import { prepararServiciosEnDolares } from '../servicios/api'
import { SIN_ASIGNAR } from './moverPlata'

/** Datos del formulario de gasto. */
export interface DatosGasto {
  categoria_mensual_id: string
  descripcion: string
  monto: number | string
  fecha_transaccion: FechaISO
  medio_pago?: MedioPago | ''
  /** Tarjeta de un gasto en un pago con credito (F4). Se ignora con otros medios. */
  tarjeta_id?: string | null
  /** F1: si es USD, `monto` se calcula con monto_original * cotizacion. */
  moneda?: Moneda
  monto_original?: number | string | null
  cotizacion?: number | string | null
  tipo_cotizacion?: TipoCotizacionGasto | null
  /** F2: cuenta de donde salio la plata. Los gastos con credito no llevan cuenta. */
  cuenta_id?: string | null
}

/** La tarjeta solo se guarda en gastos con credito (lo exige la base). */
function tarjetaDelGasto(payload: DatosGasto): string | null {
  return payload.medio_pago === 'credito' ? payload.tarjeta_id || null : null
}

/** Un gasto con credito no sale de ninguna cuenta hasta pagar el resumen. */
function cuentaDelGasto(payload: DatosGasto): string | null {
  return payload.medio_pago === 'credito' ? null : payload.cuenta_id || null
}

/** Columnas de moneda de un gasto: en pesos van vacias (lo exige la base). */
function camposMoneda(payload: DatosGasto) {
  if (payload.moneda !== 'USD') {
    return { moneda: 'ARS', monto_original: null, cotizacion: null, tipo_cotizacion: null }
  }
  return {
    moneda: 'USD',
    monto_original: Number(payload.monto_original),
    cotizacion: Number(payload.cotizacion),
    tipo_cotizacion: payload.tipo_cotizacion || 'manual',
  }
}

/**
 * Valida el formulario y devuelve el monto en pesos; lanza un Error si falta
 * algo. En un gasto en dolares el monto sale de monto_original * cotizacion.
 */
export function validarGasto(payload: DatosGasto): number {
  if (payload.moneda === 'USD') {
    const original = Number(payload.monto_original)
    const cotizacion = Number(payload.cotizacion)
    if (!Number.isFinite(original) || original <= 0) {
      throw new Error('El monto en dólares debe ser un número mayor a 0.')
    }
    if (!Number.isFinite(cotizacion) || cotizacion <= 0) {
      throw new Error('Falta la cotización del dólar.')
    }
    payload = { ...payload, monto: aPesos(original, cotizacion) }
  }
  const monto = Number(payload.monto)
  const camposFaltantes = [
    ['categoría', payload.categoria_mensual_id],
    ['descripción', payload.descripcion?.trim()],
    ['fecha', payload.fecha_transaccion],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name)

  if (camposFaltantes.length > 0) {
    throw new Error(`Faltan datos obligatorios: ${camposFaltantes.join(', ')}.`)
  }
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new Error('El monto debe ser un número mayor a 0.')
  }
  return monto
}

/**
 * Inicializa un periodo: crea periodo + fondos + categorias + ingresos fijos.
 * Idempotente: si existe, devuelve el ID sin duplicar.
 * Se envian ambos parametros para desambiguar la firma de la RPC.
 */
export async function inicializarPeriodo(periodo: Periodo, arrastrarSaldos = true) {
  await prepararAportesEnDolares()
  await prepararServiciosEnDolares(periodo)
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('inicializar_periodo', {
    p_periodo: periodo,
    p_arrastrar_saldos: arrastrarSaldos,
  })

  if (error) throw error
  return data // UUID del periodo creado/existente
}

/**
 * Carga el periodo: sus fondos mensuales y categorias.
 * Se traen los movimientos con su detalle porque la pantalla del mes los lista
 * para editar/eliminar; asi el gasto por fondo y la lista salen de la misma query.
 * Filtra por periodo_id y usuario (garantizado por RLS).
 */
export async function obtenerFondosMensuales(periodoId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('fondos_mensuales')
    .select(
      `*, categorias_mensuales(
        *,
        movimientos(
          id,
          descripcion,
          monto,
          fecha_transaccion,
          medio_pago,
          tarjeta_id,
          moneda,
          monto_original,
          cotizacion,
          tipo_cotizacion,
          cuenta_id,
          compra_cuota_id,
          servicio_id,
          numero_cuota,
          total_cuotas
        )
      )`,
    )
    .eq('periodo_id', periodoId)
    .order('nombre', { ascending: true })

  if (error) throw error
  // Ordenar categorías alfabéticamente dentro de cada fondo
  if (data) {
    data.forEach((fondo) => {
      if (fondo.categorias_mensuales) {
        fondo.categorias_mensuales.sort((a, b) => a.nombre.localeCompare(b.nombre))
      }
    })
  }
  // Un fondo de ahorro que ya es un frasco solo se muestra si tuvo gastos ese mes.
  return (data || []).filter((f) => !f.convertido || gastoDelFondo(f) > 0)
}

/**
 * Resumen del periodo: ingresos, presupuesto, gasto, dinero sin asignar.
 * Para quien usa la app sin fondos trae ademas `sinFondos`, con la plata libre:
 * de ahi cuentasDelMes y origenesDePlata saben en que modo esta la cuenta.
 */
export async function obtenerResumenPeriodo(periodoId: string) {
  const supabase = getSupabase()
  const [resumen, pagos, plata] = await Promise.all([
    supabase.from('v_resumen_periodo').select('*').eq('periodo_id', periodoId).maybeSingle(),
    // total_apartado junta frascos, inversiones y deudas: esto separa lo que fue a deudas.
    supabase
      .from('plata_apartada')
      .select('monto')
      .eq('periodo_id', periodoId)
      .not('deuda_id', 'is', null),
    supabase
      .from('v_plata_sin_fondos')
      .select('libre, guardado_en_fondos')
      .eq('periodo_id', periodoId)
      .maybeSingle(),
  ])

  if (resumen.error) throw resumen.error
  if (pagos.error) throw pagos.error
  if (plata.error) throw plata.error
  if (!resumen.data) return null
  const total_pagado_deudas = pagos.data.reduce((total, p) => total + Number(p.monto), 0)
  return { ...resumen.data, total_pagado_deudas, sinFondos: plata.data }
}

/**
 * Obtiene un periodo especifico por fecha.
 */
export async function obtenerPeriodo(periodo: Periodo) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('periodos_mes')
    .select('*')
    .eq('periodo', periodo)
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * Re-clona los fondos/categorias de la plantilla hacia un periodo ya existente.
 * Util cuando el mes se inicializo antes de configurar la plantilla.
 * @returns {Promise<number>} Cantidad de fondos nuevos creados.
 */
export async function sincronizarFondosDesdePlantilla(periodo: Periodo) {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('sincronizar_fondos_desde_plantilla', {
    p_periodo: periodo,
  })

  if (error) throw error
  return data ?? 0
}

/**
 * Actualiza un fondo mensual (tipicamente su monto presupuestado).
 * @param {string} fondoId
 * @param {object} payload - { monto_presupuestado }
 */
export async function actualizarFondoMensual(
  fondoId: string,
  payload: CambiosFila<'fondos_mensuales'>,
) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('fondos_mensuales')
    .update(payload)
    .eq('id', fondoId)
    .select()

  if (error) throw error
  return data[0]
}

/**
 * Registra un gasto (movimiento simple).
 * El `usuario_id` se adjunta explicitamente: la policy RLS exige
 * `usuario_id = auth.uid()` y omitirlo devuelve 403 Forbidden.
 * @param {object} payload - { categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago }
 */
export async function crearGasto(payload: DatosGasto) {
  const supabase = getSupabase()

  const {
    data: { user },
    error: errorUsuario,
  } = await supabase.auth.getUser()

  if (errorUsuario) throw errorUsuario
  if (!user) throw new Error('Sesión expirada. Volvé a iniciar sesión para registrar el gasto.')

  const monto = validarGasto(payload)

  const { data, error } = await supabase
    .from('movimientos')
    .insert([
      {
        usuario_id: user.id,
        categoria_mensual_id: payload.categoria_mensual_id,
        descripcion: payload.descripcion.trim(),
        monto,
        fecha_transaccion: payload.fecha_transaccion,
        medio_pago: payload.medio_pago || 'efectivo',
        tarjeta_id: tarjetaDelGasto(payload),
        cuenta_id: cuentaDelGasto(payload),
        ...camposMoneda(payload),
      },
    ])
    .select()

  if (error) throw error
  return data[0]
}

/**
 * Edita un gasto ya registrado.
 * El periodo cerrado lo rechaza el trigger `tr_bloquear_cambios_movimientos_cerrado`
 * (Regla R5); aca solo se validan los datos del formulario.
 * @param {string} movimientoId
 * @param {object} payload - { categoria_mensual_id, descripcion, monto, fecha_transaccion, medio_pago }
 */
export async function actualizarGasto(movimientoId: string, payload: DatosGasto) {
  const supabase = getSupabase()

  const monto = validarGasto(payload)

  const { data, error } = await supabase
    .from('movimientos')
    .update({
      categoria_mensual_id: payload.categoria_mensual_id,
      descripcion: payload.descripcion.trim(),
      monto,
      fecha_transaccion: payload.fecha_transaccion,
      medio_pago: payload.medio_pago || 'efectivo',
      tarjeta_id: tarjetaDelGasto(payload),
      cuenta_id: cuentaDelGasto(payload),
      ...camposMoneda(payload),
    })
    .eq('id', movimientoId)
    .select()

  if (error) throw error
  return data[0]
}

/**
 * Elimina un gasto. El trigger de periodo cerrado bloquea el borrado (Regla R5).
 * @param {string} movimientoId
 */
export async function eliminarGasto(movimientoId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('movimientos').delete().eq('id', movimientoId)

  if (error) throw error
}

/**
 * Obtiene los ingresos de un periodo.
 */
export async function obtenerIngresos(periodoId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('ingresos')
    .select('*')
    .eq('periodo_id', periodoId)
    .order('fecha', { ascending: false })

  if (error) throw error
  return data || []
}

/**
 * Obtiene la plantilla de fondos del usuario.
 */
export async function obtenerFondosPlantilla() {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('fondos_plantilla')
    .select('*, categorias_plantilla(*)')
    .eq('activo', true)
    .order('nombre', { ascending: true })

  if (error) throw error
  // Ordenar categorías alfabéticamente dentro de cada fondo
  if (data) {
    data.forEach((fondo) => {
      if (fondo.categorias_plantilla) {
        fondo.categorias_plantilla.sort((a, b) => a.nombre.localeCompare(b.nombre))
      }
    })
  }
  return data || []
}

/**
 * Crea un nuevo fondo en la plantilla.
 */
export async function crearFondoPlantilla(payload: NuevaFila<'fondos_plantilla'>) {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('fondos_plantilla').insert([payload]).select()

  if (error) throw error
  return data[0]
}

/**
 * Crea una nueva categoria dentro de un fondo plantilla.
 */
export async function crearCategoriaPlantilla(payload: NuevaFila<'categorias_plantilla'>) {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('categorias_plantilla').insert([payload]).select()

  if (error) throw error
  return data[0]
}

/**
 * Actualiza un fondo de la plantilla.
 * @param {string} fondoId
 * @param {object} payload - { nombre, monto_sugerido, tipo }
 */
export async function actualizarFondoPlantilla(
  fondoId: string,
  payload: CambiosFila<'fondos_plantilla'>,
) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('fondos_plantilla')
    .update(payload)
    .eq('id', fondoId)
    .select()

  if (error) throw error
  return data[0]
}

/**
 * Elimina un fondo plantilla y sus categorias asociadas.
 */
export async function eliminarFondoPlantilla(fondoId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('fondos_plantilla').delete().eq('id', fondoId)

  if (error) throw error
}

/**
 * Elimina una categoria plantilla.
 */
export async function eliminarCategoriaPlantilla(categoriaId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('categorias_plantilla').delete().eq('id', categoriaId)

  if (error) throw error
}

/**
 * Pasa un monto a un fondo, desde otro fondo o desde el dinero sin asignar
 * (origen_id = SIN_ASIGNAR).
 */
export async function transferirEntreFondos(payload: {
  periodo_id: string
  origen_id: string
  destino_id: string
  monto: number
  motivo?: string
}) {
  const supabase = getSupabase()
  if (payload.origen_id === SIN_ASIGNAR) {
    const { data, error } = await supabase.rpc('asignar_a_fondo', {
      p_periodo_id: payload.periodo_id,
      p_destino_id: payload.destino_id,
      p_monto: payload.monto,
      p_motivo: payload.motivo || 'Dinero sin asignar',
    })

    if (error) throw error
    return data
  }

  const { data, error } = await supabase.rpc('transferir_entre_fondos', {
    p_periodo_id: payload.periodo_id,
    p_origen_id: payload.origen_id,
    p_destino_id: payload.destino_id,
    p_monto: payload.monto,
    p_motivo: payload.motivo || 'Reasignación de fondos',
  })

  if (error) throw error
  return data
}

/**
 * Cierra un periodo, congelando sus movimientos en solo lectura (RPC Fase 3).
 * @param {date} periodo - Fecha del periodo (ej. "2026-08-01")
 */
export async function cerrarPeriodo(periodo: Periodo) {
  const supabase = getSupabase()
  const { error } = await supabase.rpc('cerrar_periodo', { p_periodo: periodo })

  if (error) throw error
}

/**
 * Obtiene el historial de transferencias de un periodo.
 */
export async function obtenerHistorialTransferencias(periodoId: string) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('transferencias_fondos')
    .select(
      `
      *,
      fondo_origen:fondo_origen_id(nombre),
      fondo_destino:fondo_destino_id(nombre)
    `,
    )
    .eq('periodo_id', periodoId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

/**
 * Obtiene todos los movimientos de un período (para exportación, análisis).
 */
export async function obtenerMovimientosDelPeriodo(periodoId: string) {
  const supabase = getSupabase()
  // Verifica que el período existe (RLS lo filtrará automáticamente)
  const { error: errPeriodo } = await supabase
    .from('periodos_mes')
    .select('id')
    .eq('id', periodoId)
    .single()

  if (errPeriodo) throw errPeriodo

  const { data, error } = await supabase
    .from('movimientos')
    .select(
      `
      id,
      fecha_transaccion,
      descripcion,
      monto,
      medio_pago,
      numero_cuota,
      total_cuotas,
      categoria_mensual_id,
      categorias_mensuales!inner(nombre, fondo_mensual_id, fondos_mensuales!inner(nombre, tipo, periodo_id))
    `,
    )
    // Solo los movimientos del periodo pedido (antes traia los de todos los meses).
    .eq('categorias_mensuales.fondos_mensuales.periodo_id', periodoId)
    .order('fecha_transaccion', { ascending: false })

  if (error) throw error
  return data || []
}

/**
 * Obtiene datos de analytics anuales: últimos 12 meses resumidos.
 */
export async function obtenerAnalyticsAnual() {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('v_analytics_anual').select('*').limit(12)

  if (error) throw error
  return data || []
}

/**
 * Crea un nuevo ingreso en un periodo.
 * @param {object} payload - { periodo_id, descripcion, monto, es_fijo, fecha }
 */
export async function crearIngreso(payload: NuevaFila<'ingresos'>) {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('ingresos').insert([payload]).select()

  if (error) throw error
  return data[0]
}

/**
 * Actualiza un ingreso existente.
 * @param {string} ingresoId - ID del ingreso a actualizar
 * @param {object} payload - Campos a actualizar (descripcion, monto, es_fijo, fecha)
 */
export async function actualizarIngreso(ingresoId: string, payload: CambiosFila<'ingresos'>) {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('ingresos')
    .update(payload)
    .eq('id', ingresoId)
    .select()

  if (error) throw error
  return data[0]
}

/**
 * Elimina un ingreso.
 * @param {string} ingresoId - ID del ingreso a eliminar
 */
export async function eliminarIngreso(ingresoId: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('ingresos').delete().eq('id', ingresoId)

  if (error) throw error
}

/**
 * Reabre un periodo cerrado. Es la unica via permitida por la base:
 * un UPDATE directo de `estado` sobre un periodo cerrado se rechaza.
 * @param {string} periodo - Fecha del periodo (ej. "2026-08-01")
 */
export async function reabrirPeriodo(periodo: Periodo) {
  const supabase = getSupabase()
  const { error } = await supabase.rpc('reabrir_periodo', { p_periodo: periodo })

  if (error) throw error
}

/**
 * Suscripciones activas y compras con cuotas pendientes sin categoria:
 * no se cobran en ningun mes hasta que se les asigne una.
 * @returns {Promise<Array<{tipo: 'suscripcion'|'compra', id: string, descripcion: string, monto: number}>>}
 */
export async function obtenerCargosSinCategoria() {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('v_cargos_sin_categoria')
    .select('*')
    .order('descripcion', { ascending: true })

  if (error) throw error
  return data || []
}

/**
 * Asigna una categoria de plantilla a una suscripcion o compra en cuotas.
 * @param {{tipo: 'suscripcion'|'compra', id: string, categoriaPlantillaId: string}} params
 */
export async function asignarCategoriaCargo({
  tipo,
  id,
  categoriaPlantillaId,
}: {
  tipo: 'suscripcion' | 'compra'
  id: string
  categoriaPlantillaId: string
}) {
  if (!categoriaPlantillaId) throw new Error('Elegí una categoría.')
  const tabla = tipo === 'suscripcion' ? 'suscripciones' : 'compras_cuotas'

  const supabase = getSupabase()
  const { error } = await supabase
    .from(tabla)
    .update({ categoria_plantilla_id: categoriaPlantillaId })
    .eq('id', id)

  if (error) throw error
}
