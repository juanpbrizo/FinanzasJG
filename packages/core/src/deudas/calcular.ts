import { pesosDelPase } from '../frascos/calcular'
import { formatEnMoneda, type Moneda } from '../moneda/cotizaciones'
import { fondosVigentes, type FondoConMovimientos } from '../presupuesto/estadoFondo'
import type { OrigenPlata } from '../presupuesto/moverPlata'

export interface Deuda {
  id: string
  nombre: string
  moneda: Moneda
  /** Lo que falta pagar, en la moneda de la deuda. */
  saldo: number
  pagado: number
}

const centavos = (n: number) => Math.round(n * 100) / 100

/** Cuanto se pago ya de una deuda. */
export function estadoDeuda(deuda: Pick<Deuda, 'saldo' | 'pagado' | 'moneda'>) {
  const total = centavos(deuda.saldo + deuda.pagado)
  const saldada = deuda.saldo <= 0
  return {
    saldada,
    porcentaje: saldada ? 100 : total > 0 ? (deuda.pagado / total) * 100 : 0,
    detalle: saldada
      ? '¡Deuda saldada!'
      : deuda.pagado > 0
        ? `Ya pagaste ${formatEnMoneda(deuda.moneda, deuda.pagado)}.`
        : 'Todavía no abonaste nada.',
  }
}

/** Total que se debe, por moneda. */
export function totalDeudas(deudas: Pick<Deuda, 'moneda' | 'saldo'>[]) {
  const total: Record<Moneda, number> = { ARS: 0, USD: 0 }
  for (const d of deudas) total[d.moneda] = centavos(total[d.moneda] + d.saldo)
  return total
}

export interface Pago {
  /** En la moneda de la deuda. */
  monto: number
  cotizacion: number
  origen: OrigenPlata | undefined
}

/** Mensaje de error de un pago, o null si se puede hacer. No mira si es de mas. */
export function errorDelPago(deuda: Deuda | undefined, pago: Pago): string | null {
  if (!deuda) return 'Elegí una deuda.'
  if (!Number.isFinite(pago.monto) || pago.monto <= 0) return 'El monto debe ser mayor a 0.'
  const pesos = pesosDelPase(deuda.moneda, pago.monto, pago.cotizacion)
  if (pesos === null) return 'Falta la cotización del dólar.'
  if (!pago.origen) return 'Elegí de dónde sale la plata.'
  if (pesos > pago.origen.disponible)
    return `No alcanza: en ${pago.origen.nombre} hay ${formatEnMoneda('ARS', pago.origen.disponible)}.`
  return null
}

/** Se quiere pagar mas de lo que se debe. */
export const pagaDeMas = (deuda: Deuda | undefined, monto: number) => !!deuda && monto > deuda.saldo

/** Fondos a los que se les puede pasar plata. A uno de deuda no: las deudas se abonan. */
export function fondosParaPasarPlata<F extends FondoConMovimientos & { tipo?: string }>(
  fondos: F[] | null | undefined,
): F[] {
  return fondosVigentes(fondos).filter((f) => f.tipo !== 'deuda')
}

/** Lo que la persona escribe al pasar sus fondos de deuda a la seccion. */
export interface DeudaAPasar {
  nombre: string
  moneda: Moneda
  monto: number
}

/** Una deuda por fondo o, con `unida`, una sola que junta todos. */
export function armarConversion(
  fondos: { plantilla_id: string }[],
  porFondo: Record<string, DeudaAPasar>,
  unida: DeudaAPasar | null,
) {
  return unida
    ? [{ ...unida, fondos: fondos.map((f) => f.plantilla_id) }]
    : fondos.map((f) => ({ ...porFondo[f.plantilla_id], fondos: [f.plantilla_id] }))
}

/** Cuentas desde las que se puede pagar: una en dolares solo paga dolares. */
export function cuentasParaPagar<C extends { activa: boolean; moneda: string }>(
  cuentas: C[] | null | undefined,
  moneda: Moneda | undefined,
): C[] {
  return (cuentas ?? []).filter((c) => c.activa && (moneda === 'USD' || c.moneda === 'ARS'))
}
