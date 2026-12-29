import type { Database } from '../database.types'
import { getSupabase } from '../supabase'
import type { FilaExportada } from './csv'

/** Supabase devuelve como mucho 1000 filas por pedido. */
const PAGINA = 1000

export async function traerTodo<T>(
  pedir: (
    desde: number,
    hasta: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const { data, error } = await pedir(filas.length, filas.length + PAGINA - 1)
    if (error) throw error
    filas.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGINA) return filas
  }
}

/** Todos los gastos e ingresos de la cuenta, de todos los meses. */
export async function obtenerFilasParaExportar(): Promise<FilaExportada[]> {
  const supabase = getSupabase()
  const [gastos, ingresos] = await Promise.all([
    traerTodo((desde, hasta) =>
      supabase
        .from('movimientos')
        .select(
          `fecha_transaccion, descripcion, monto, medio_pago, moneda, monto_original,
           numero_cuota, total_cuotas,
           categorias_mensuales(nombre, fondos_mensuales(nombre))`,
        )
        .order('id')
        .range(desde, hasta),
    ),
    traerTodo((desde, hasta) =>
      supabase
        .from('ingresos')
        .select('fecha, descripcion, monto, moneda, monto_original')
        .order('id')
        .range(desde, hasta),
    ),
  ])
  return [
    ...gastos.map((m): FilaExportada => ({
      fecha: m.fecha_transaccion,
      tipo: 'Gasto',
      descripcion: m.descripcion,
      fondo: m.categorias_mensuales?.fondos_mensuales?.nombre ?? '',
      categoria: m.categorias_mensuales?.nombre ?? '',
      medioPago: m.medio_pago,
      monto: Number(m.monto),
      montoDolares: m.moneda === 'USD' ? Number(m.monto_original) : null,
      cuota: m.numero_cuota ? `${m.numero_cuota}/${m.total_cuotas}` : '',
    })),
    ...ingresos.map((i): FilaExportada => ({
      fecha: i.fecha,
      tipo: 'Ingreso',
      descripcion: i.descripcion,
      fondo: '',
      categoria: '',
      medioPago: '',
      monto: Number(i.monto),
      montoDolares: i.moneda === 'USD' ? Number(i.monto_original) : null,
      cuota: '',
    })),
  ]
}

type Tabla = keyof Database['public']['Tables']

/** Cada tabla con datos de la persona y la columna para paginarla. */
const TABLAS: [Tabla, string][] = [
  ['periodos_mes', 'id'],
  ['fondos_plantilla', 'id'],
  ['categorias_plantilla', 'id'],
  ['fondos_mensuales', 'id'],
  ['categorias_mensuales', 'id'],
  ['ingresos', 'id'],
  ['salarios_anteriores', 'periodo'],
  ['movimientos', 'id'],
  ['transferencias_fondos', 'id'],
  ['frascos', 'id'],
  ['plata_apartada', 'id'],
  ['aportes_pendientes', 'frasco_id'],
  ['deudas', 'id'],
  ['correcciones_deuda', 'id'],
  ['inversiones', 'id'],
  ['ajustes_inversion', 'id'],
  ['aportes_pendientes_inversion', 'inversion_id'],
  ['tarjetas_credito', 'id'],
  ['compras_cuotas', 'id'],
  ['resumenes_pagados', 'id'],
  ['suscripciones', 'id'],
  ['servicios_fijos', 'id'],
  ['servicios_montos', 'servicio_id,desde'],
  ['cuentas', 'id'],
  ['movimientos_cuenta', 'id'],
  ['reglas_categoria', 'id'],
  ['cotizaciones_usuario', 'tipo'],
  ['preferencias_usuario', 'usuario_id'],
]

/** Copia completa de la cuenta, tabla por tabla. RLS limita a lo propio. */
export async function obtenerCopiaCompleta() {
  const supabase = getSupabase()
  const tablas: Record<string, unknown[]> = {}
  for (const [tabla, orden] of TABLAS) {
    tablas[tabla] = await traerTodo<unknown>((desde, hasta) =>
      supabase.from(tabla).select('*').order(orden).range(desde, hasta),
    )
  }
  return tablas
}

/** Borra la cuenta y todos sus datos. No se puede deshacer. */
export async function eliminarMiCuenta() {
  const supabase = getSupabase()
  const { error } = await supabase.rpc('eliminar_mi_cuenta')
  if (error) throw error
}
