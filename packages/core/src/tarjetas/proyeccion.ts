/** Lo que la proyeccion necesita de una compra en cuotas. */
export interface CompraParaProyeccion {
  id: string
  descripcion: string
  monto_total: number | string | null
  cantidad_cuotas: number | string | null
  primer_periodo_impacto: string
  saldo_recalculado?: number | string | null
  recalculo_desde_cuota?: number | string | null
}

/** Cuota liquidada (real) o proyectada (sintetica). */
export interface FilaProyeccion {
  id: string
  compra_cuota_id: string | null
  fecha_transaccion: string
  descripcion: string
  monto: number
  monto_teorico: number | null
  numero_cuota: number | null
  total_cuotas: number | null
  ajustado_manualmente: boolean
  es_sintetica?: boolean
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function toMonthKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

function parseMonthDate(value: string): Date | null {
  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return null
  return startOfMonth(parsed)
}

/**
 * Monto de la cuota `numero` repartiendo `total` en `cantidad` cuotas: la
 * ultima absorbe el redondeo. Igual que `monto_cuota_teorico` en la base.
 */
export function montoCuotaTeorico(total: number, cantidad: number, numero: number): number {
  const base = Math.round((total / cantidad) * 100) / 100
  if (numero < cantidad) return base
  return Math.round((total - base * (cantidad - 1)) * 100) / 100
}

/**
 * Monto vigente de una cuota, teniendo en cuenta un "recalcular saldo".
 * Igual que `monto_cuota` en la base.
 */
export function montoCuota(
  compra: Pick<
    CompraParaProyeccion,
    'monto_total' | 'cantidad_cuotas' | 'saldo_recalculado' | 'recalculo_desde_cuota'
  >,
  numero: number,
): number {
  const cantidad = Number(compra.cantidad_cuotas || 0)
  const saldo = compra.saldo_recalculado == null ? null : Number(compra.saldo_recalculado)
  const desde = compra.recalculo_desde_cuota == null ? null : Number(compra.recalculo_desde_cuota)

  if (saldo != null && desde != null && numero >= desde) {
    return montoCuotaTeorico(saldo, cantidad - desde + 1, numero - desde + 1)
  }
  return montoCuotaTeorico(Number(compra.monto_total || 0), cantidad, numero)
}

/**
 * Construye una proyeccion de 12 meses combinando compras programadas y
 * movimientos ya liquidados.
 */
export function construirProyeccionCuotas<M extends FilaProyeccion>(
  compras: CompraParaProyeccion[] = [],
  movimientos: M[] = [],
): (M | FilaProyeccion)[] {
  const hoy = startOfMonth(new Date())
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 12, 1)
  const movimientosPorClave = new Map(
    movimientos.map((movimiento) => [
      `${movimiento.compra_cuota_id}:${movimiento.numero_cuota}`,
      movimiento,
    ]),
  )

  const filas: (M | FilaProyeccion)[] = []

  for (const compra of compras) {
    const primerPeriodo = parseMonthDate(compra.primer_periodo_impacto)
    const cuotasTotales = Number(compra.cantidad_cuotas || 0)
    const montoTotal = Number(compra.monto_total || 0)

    if (!primerPeriodo || cuotasTotales < 1 || montoTotal <= 0) continue

    for (let numeroCuota = 1; numeroCuota <= cuotasTotales; numeroCuota += 1) {
      const periodoCuota = new Date(
        primerPeriodo.getFullYear(),
        primerPeriodo.getMonth() + (numeroCuota - 1),
        1,
      )

      if (periodoCuota < hoy || periodoCuota >= fin) continue

      const clave = `${compra.id}:${numeroCuota}`
      const movimientoReal = movimientosPorClave.get(clave)
      const montoTeorico = montoCuotaTeorico(montoTotal, cuotasTotales, numeroCuota)
      const montoVigente = montoCuota(compra, numeroCuota)

      if (movimientoReal) {
        filas.push(movimientoReal)
        continue
      }

      filas.push({
        id: `proyeccion-${clave}`,
        compra_cuota_id: compra.id,
        fecha_transaccion: toMonthKey(periodoCuota) + '-01',
        descripcion: compra.descripcion,
        monto: montoVigente,
        monto_teorico: montoTeorico,
        numero_cuota: numeroCuota,
        total_cuotas: cuotasTotales,
        ajustado_manualmente: false,
        es_sintetica: true,
      })
    }
  }

  return filas.sort((a, b) => {
    const fechaA = a.fecha_transaccion || ''
    const fechaB = b.fecha_transaccion || ''
    if (fechaA !== fechaB) return fechaA.localeCompare(fechaB)
    const cuotaA = Number(a.numero_cuota || 0)
    const cuotaB = Number(b.numero_cuota || 0)
    return cuotaA - cuotaB
  })
}
