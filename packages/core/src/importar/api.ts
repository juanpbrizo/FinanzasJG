import { getSupabase } from '../supabase'
import { validarGasto, type DatosGasto } from '../presupuesto/api'
import type { NuevaFila } from '../tipos'

/**
 * F6: guarda de una vez los gastos e ingresos importados. Cada lista va en un
 * solo insert: si una fila falla no se guarda ninguna de esa lista.
 */
export async function importarMovimientos(datos: {
  gastos: DatosGasto[]
  ingresos: NuevaFila<'ingresos'>[]
}): Promise<{ gastos: number; ingresos: number }> {
  const supabase = getSupabase()
  const {
    data: { user },
    error: errorUsuario,
  } = await supabase.auth.getUser()
  if (errorUsuario) throw errorUsuario
  if (!user) throw new Error('Sesión expirada. Volvé a iniciar sesión.')

  const filasGastos = datos.gastos.map((g) => ({
    usuario_id: user.id,
    categoria_mensual_id: g.categoria_mensual_id,
    descripcion: g.descripcion.trim(),
    monto: validarGasto(g),
    fecha_transaccion: g.fecha_transaccion,
    medio_pago: g.medio_pago || 'debito',
    cuenta_id: g.medio_pago === 'credito' ? null : g.cuenta_id || null,
    tarjeta_id: g.medio_pago === 'credito' ? g.tarjeta_id || null : null,
  }))

  if (filasGastos.length) {
    const { error } = await supabase.from('movimientos').insert(filasGastos)
    if (error) throw error
  }
  if (datos.ingresos.length) {
    const { error } = await supabase.from('ingresos').insert(datos.ingresos)
    if (error) {
      throw new Error(
        `Se guardaron ${filasGastos.length} gastos pero fallaron los ingresos: ${error.message}`,
      )
    }
  }
  return { gastos: filasGastos.length, ingresos: datos.ingresos.length }
}
