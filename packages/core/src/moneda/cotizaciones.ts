/** F1: monedas y cotizaciones del dolar. */
import { formatCurrency } from '../formatters'

export type Moneda = 'ARS' | 'USD'
export type TipoCotizacion = 'oficial' | 'mep' | 'tarjeta' | 'blue'
/** En un gasto tambien se puede escribir la cotizacion a mano. */
export type TipoCotizacionGasto = TipoCotizacion | 'manual'

export const TIPOS_COTIZACION: TipoCotizacion[] = ['oficial', 'mep', 'tarjeta', 'blue']

export const NOMBRE_COTIZACION: Record<TipoCotizacionGasto, string> = {
  oficial: 'Oficial',
  mep: 'MEP',
  tarjeta: 'Tarjeta',
  blue: 'Blue',
  manual: 'A mano',
}

export type Cotizaciones = Partial<Record<TipoCotizacion, { valor: number; actualizado: string }>>

/** Fuente publica de cotizaciones (precio de venta). */
export const URL_DOLARAPI = 'https://dolarapi.com/v1/dolares'

const CASA_A_TIPO: Record<string, TipoCotizacion> = {
  oficial: 'oficial',
  bolsa: 'mep',
  tarjeta: 'tarjeta',
  blue: 'blue',
}

/** Lee la respuesta de dolarapi.com; ignora lo que no reconoce. */
export function leerDolarApi(respuesta: unknown): Partial<Record<TipoCotizacion, number>> {
  const resultado: Partial<Record<TipoCotizacion, number>> = {}
  if (!Array.isArray(respuesta)) return resultado
  for (const fila of respuesta) {
    if (!fila || typeof fila !== 'object') continue
    const { casa, venta } = fila as { casa?: unknown; venta?: unknown }
    const tipo = typeof casa === 'string' ? CASA_A_TIPO[casa] : undefined
    const valor = Number(venta)
    if (tipo && Number.isFinite(valor) && valor > 0) resultado[tipo] = valor
  }
  return resultado
}

/** Pasa dolares a pesos con la cotizacion dada, redondeado a centavos. */
export function aPesos(montoUsd: number, cotizacion: number): number {
  return Math.round(montoUsd * cotizacion * 100) / 100
}

const formatoUsd = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'code',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** 12.5 -> "USD 12,50" */
export function formatUsd(monto: number): string {
  return formatoUsd.format(monto).replace(/\u00a0/g, ' ')
}

/** Un monto en su moneda: "$ 1.500,00" o "USD 10,00". */
export function formatEnMoneda(moneda: string | null | undefined, monto: number): string {
  return moneda === 'USD' ? formatUsd(monto) : formatCurrency(monto)
}

/** Detalle de un gasto en dolares: "USD 10,00 a $ 1.500" */
export function detalleMoneda(mov: {
  moneda?: string | null
  monto_original?: number | string | null
  cotizacion?: number | string | null
}): string | null {
  if (mov.moneda !== 'USD' || mov.monto_original == null || mov.cotizacion == null) return null
  const cot = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(
    Number(mov.cotizacion),
  )
  return `${formatUsd(Number(mov.monto_original))} a $ ${cot}`
}

/** Cotizacion con la que se cobran las suscripciones en dolares (igual que la base). */
export function cotizacionSuscripciones(cotizaciones: Cotizaciones | undefined): number | null {
  return cotizaciones?.tarjeta?.valor ?? cotizaciones?.oficial?.valor ?? null
}

/** Monto en pesos de una suscripcion; null si es en dolares y no hay cotizacion. */
export function suscripcionEnPesos(
  s: { monto: number | string; moneda?: string | null },
  cotizacion: number | null,
): number | null {
  if (s.moneda !== 'USD') return Number(s.monto)
  return cotizacion ? aPesos(Number(s.monto), cotizacion) : null
}
