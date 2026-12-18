/** F2: cuentas y billeteras. Logica pura (sin Supabase). */

export type TipoCuenta = 'efectivo' | 'banco' | 'billetera' | 'inversion'
export type TipoMovimientoCuenta = 'transferencia' | 'egreso' | 'ingreso' | 'ajuste'

export const TIPOS_CUENTA: { valor: TipoCuenta; etiqueta: string }[] = [
  { valor: 'banco', etiqueta: 'Banco' },
  { valor: 'billetera', etiqueta: 'Billetera virtual' },
  { valor: 'efectivo', etiqueta: 'Efectivo' },
  { valor: 'inversion', etiqueta: 'Inversión' },
]

export interface MovimientoCuentaNuevo {
  tipo: TipoMovimientoCuenta
  desde_cuenta_id: string | null
  hacia_cuenta_id: string | null
  monto: number
  monto_destino?: number | null
  fecha: string
  descripcion?: string | null
}

/**
 * Ajuste para que el saldo calculado quede igual al saldo real que ve la
 * persona en el banco. null si ya coinciden.
 */
export function ajusteParaConciliar(
  cuentaId: string,
  saldoCalculado: number,
  saldoReal: number,
  fecha: string,
): MovimientoCuentaNuevo | null {
  const diferencia = Math.round((saldoReal - saldoCalculado) * 100) / 100
  if (diferencia === 0) return null
  return {
    tipo: 'ajuste',
    desde_cuenta_id: diferencia < 0 ? cuentaId : null,
    hacia_cuenta_id: diferencia > 0 ? cuentaId : null,
    monto: Math.abs(diferencia),
    fecha,
    descripcion: 'Conciliación',
  }
}

/** Arma una transferencia; si las monedas difieren hace falta el monto que entra. */
export function armarTransferencia(datos: {
  desde: { id: string; moneda: string }
  hacia: { id: string; moneda: string }
  monto: number
  montoDestino?: number | null
  fecha: string
  descripcion?: string
}): MovimientoCuentaNuevo {
  if (datos.desde.id === datos.hacia.id) throw new Error('Elegí dos cuentas distintas.')
  if (!(datos.monto > 0)) throw new Error('El monto debe ser mayor a 0.')
  const mismaMoneda = datos.desde.moneda === datos.hacia.moneda
  if (!mismaMoneda && !(Number(datos.montoDestino) > 0)) {
    throw new Error('Indicá cuánto entra en la otra cuenta (cambian las monedas).')
  }
  return {
    tipo: 'transferencia',
    desde_cuenta_id: datos.desde.id,
    hacia_cuenta_id: datos.hacia.id,
    monto: datos.monto,
    monto_destino: mismaMoneda ? null : Number(datos.montoDestino),
    fecha: datos.fecha,
    descripcion: datos.descripcion?.trim() || null,
  }
}

/** Total por moneda de las cuentas activas. */
export function totalesPorMoneda(saldos: { moneda: string; saldo: number; activa: boolean }[]): {
  ARS: number
  USD: number
} {
  const total = { ARS: 0, USD: 0 }
  for (const s of saldos) {
    if (!s.activa) continue
    if (s.moneda === 'USD') total.USD += s.saldo
    else total.ARS += s.saldo
  }
  return { ARS: Math.round(total.ARS * 100) / 100, USD: Math.round(total.USD * 100) / 100 }
}
