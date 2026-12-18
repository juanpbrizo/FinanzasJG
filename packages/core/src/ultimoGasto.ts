export interface UltimoGasto {
  fondoNombre: string
  categoriaNombre: string
  medioPago?: string
  /** F2: las cuentas no cambian de id entre meses, se guarda el id. */
  cuentaId?: string | null
}

interface FondoConCategorias {
  id: string
  nombre: string
  categorias_mensuales?: { id: string; nombre: string }[] | null
}

/**
 * Busca en los fondos del mes el fondo y la categoria usados la ultima vez.
 * Se guardan por NOMBRE porque cada mes tiene sus propias filas (ids).
 * Devuelve ids vacios si ya no existen.
 */
export function resolverUltimoGasto(
  fondos: FondoConCategorias[] | null | undefined,
  ultimo: UltimoGasto | null | undefined,
) {
  const vacio = {
    fondo_id: '',
    categoria_mensual_id: '',
    medio_pago: ultimo?.medioPago || 'efectivo',
    cuenta_id: ultimo?.cuentaId || '',
  }
  if (!ultimo || !fondos?.length) return vacio
  const fondo = fondos.find((f) => f.nombre === ultimo.fondoNombre)
  if (!fondo) return vacio
  const categoria = (fondo.categorias_mensuales ?? []).find(
    (c) => c.nombre === ultimo.categoriaNombre,
  )
  return {
    fondo_id: fondo.id,
    categoria_mensual_id: categoria?.id ?? '',
    medio_pago: vacio.medio_pago,
    cuenta_id: vacio.cuenta_id,
  }
}
