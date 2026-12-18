function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function toMonthKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

function parseMonthDate(value) {
  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return null
  return startOfMonth(parsed)
}

/**
 * Monto de la cuota `numero` repartiendo `total` en `cantidad` cuotas: la
 * ultima absorbe el redondeo. Igual que `monto_cuota_teorico` en la base.
 */
export function montoCuotaTeorico(total, cantidad, numero) {
  const base = Math.round((total / cantidad) * 100) / 100
  if (numero < cantidad) return base
  return Math.round((total - base * (cantidad - 1)) * 100) / 100
}

/**
 * Monto vigente de una cuota, teniendo en cuenta un "recalcular saldo".
 * Igual que `monto_cuota` en la base.
 */
export function montoCuota(compra, numero) {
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
 * @param {Array} compras
 * @param {Array} movimientos
 * @returns {Array}
 */
export function construirProyeccionCuotas(compras = [], movimientos = []) {
  const hoy = startOfMonth(new Date())
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 12, 1)
  const movimientosPorClave = new Map(
    movimientos.map((movimiento) => [
      `${movimiento.compra_cuota_id}:${movimiento.numero_cuota}`,
      movimiento,
    ]),
  )

  const filas = []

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
