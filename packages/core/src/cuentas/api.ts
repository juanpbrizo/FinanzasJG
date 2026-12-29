import { getSupabase } from '../supabase'
import type { CambiosFila } from '../tipos'
import type { MovimientoCuentaNuevo, TipoCuenta } from './conciliar'

export interface SaldoCuenta {
  id: string
  nombre: string
  tipo: TipoCuenta
  moneda: 'ARS' | 'USD'
  activa: boolean
  saldo: number
  saldo_inicial: number
  fecha_saldo_inicial: string
}

export interface DatosCuenta {
  nombre: string
  tipo: TipoCuenta
  moneda: 'ARS' | 'USD'
  saldo_inicial: number
  fecha_saldo_inicial: string
}

/** F2: cuentas con su saldo calculado, activas primero. */
export async function obtenerSaldosCuentas(): Promise<SaldoCuenta[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('v_saldos_cuentas')
    .select('*')
    .order('activa', { ascending: false })
    .order('nombre')
  if (error) throw error
  return (data ?? []).map((c) => ({
    id: c.cuenta_id as string,
    nombre: c.nombre ?? '',
    tipo: (c.tipo ?? 'banco') as TipoCuenta,
    moneda: c.moneda === 'USD' ? 'USD' : 'ARS',
    activa: c.activa ?? true,
    saldo: Number(c.saldo ?? 0),
    saldo_inicial: Number(c.saldo_inicial ?? 0),
    fecha_saldo_inicial: c.fecha_saldo_inicial ?? '',
  }))
}

function validarCuenta(datos: Partial<DatosCuenta>) {
  if ('nombre' in datos && !datos.nombre?.trim()) throw new Error('Poné un nombre a la cuenta.')
  if ('saldo_inicial' in datos && !Number.isFinite(Number(datos.saldo_inicial))) {
    throw new Error('El saldo inicial tiene que ser un número.')
  }
}

export async function crearCuenta(datos: DatosCuenta) {
  validarCuenta(datos)
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('cuentas')
    .insert([{ ...datos, nombre: datos.nombre.trim(), saldo_inicial: Number(datos.saldo_inicial) }])
    .select()
    .single()
  if (error) {
    if (error.code === '23505') throw new Error('Ya tenés una cuenta con ese nombre.')
    throw error
  }
  return data
}

export async function actualizarCuenta(id: string, cambios: CambiosFila<'cuentas'>) {
  validarCuenta(cambios as Partial<DatosCuenta>)
  const supabase = getSupabase()
  const { error } = await supabase
    .from('cuentas')
    .update({ ...cambios, ...(cambios.nombre ? { nombre: cambios.nombre.trim() } : {}) })
    .eq('id', id)
  if (error) {
    if (error.code === '23505') throw new Error('Ya tenés una cuenta con ese nombre.')
    throw error
  }
}

/** Borra la cuenta; los gastos e ingresos quedan sin cuenta. */
export async function eliminarCuenta(id: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('cuentas').delete().eq('id', id)
  if (error) throw error
}

export async function registrarMovimientoCuenta(mov: MovimientoCuentaNuevo) {
  const supabase = getSupabase()
  const { error } = await supabase.from('movimientos_cuenta').insert([mov])
  if (error) throw error
}

export async function eliminarMovimientoCuenta(id: string) {
  const supabase = getSupabase()
  const { error } = await supabase.from('movimientos_cuenta').delete().eq('id', id)
  if (error) throw error
}

export interface ActividadCuenta {
  id: string
  origen: 'gasto' | 'ingreso' | 'cuenta'
  fecha: string
  descripcion: string
  /** Positivo si entra plata a la cuenta, negativo si sale. */
  importe: number
}

/** Ultimos movimientos de una cuenta (gastos, ingresos y transferencias). */
export async function obtenerActividadCuenta(
  cuenta: { id: string; moneda: string },
  limite = 30,
): Promise<ActividadCuenta[]> {
  const supabase = getSupabase()
  const [gastos, ingresos, propios] = await Promise.all([
    supabase
      .from('movimientos')
      .select('id, descripcion, monto, monto_original, fecha_transaccion')
      .eq('cuenta_id', cuenta.id)
      .order('fecha_transaccion', { ascending: false })
      .limit(limite),
    supabase
      .from('ingresos')
      .select('id, descripcion, monto, monto_original, fecha')
      .eq('cuenta_id', cuenta.id)
      .order('fecha', { ascending: false })
      .limit(limite),
    supabase
      .from('movimientos_cuenta')
      .select(
        'id, tipo, desde_cuenta_id, hacia_cuenta_id, monto, monto_destino, fecha, descripcion',
      )
      .or(`desde_cuenta_id.eq.${cuenta.id},hacia_cuenta_id.eq.${cuenta.id}`)
      .order('fecha', { ascending: false })
      .limit(limite),
  ])
  for (const r of [gastos, ingresos, propios]) if (r.error) throw r.error

  const NOMBRE = {
    transferencia: 'Transferencia',
    egreso: 'Egreso',
    ingreso: 'Ingreso',
    ajuste: 'Ajuste',
  }
  const filas: ActividadCuenta[] = [
    ...(gastos.data ?? []).map((g) => ({
      id: g.id,
      origen: 'gasto' as const,
      fecha: g.fecha_transaccion,
      descripcion: g.descripcion,
      importe: -Number(cuenta.moneda === 'USD' ? g.monto_original : g.monto),
    })),
    ...(ingresos.data ?? []).map((i) => ({
      id: i.id,
      origen: 'ingreso' as const,
      fecha: i.fecha,
      descripcion: i.descripcion,
      importe: Number(cuenta.moneda === 'USD' ? i.monto_original : i.monto),
    })),
    ...(propios.data ?? []).map((t) => {
      const entra = t.hacia_cuenta_id === cuenta.id
      return {
        id: t.id,
        origen: 'cuenta' as const,
        fecha: t.fecha,
        descripcion: t.descripcion || NOMBRE[t.tipo as keyof typeof NOMBRE] || t.tipo,
        importe: entra ? Number(t.monto_destino ?? t.monto) : -Number(t.monto),
      }
    }),
  ]
  return filas.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, limite)
}
