/** Servicios fijos (alquiler, luz, expensas). Lógica pura, sin Supabase. */
import { desplazarPeriodo } from '../formatters'
import { aPesos, type Cotizaciones, type Moneda } from '../moneda/cotizaciones'
import type { MedioPago } from '../tipos'

/** Lo que se paga con tarjeta de crédito es una suscripción, no un servicio fijo. */
export type MedioServicio = Exclude<MedioPago, 'credito'>

export interface MontoServicio {
  /** Primer mes en que vale ("2027-03-01"). */
  desde: string
  monto: number
  moneda: Moneda
}

export interface Servicio {
  id: string
  nombre: string
  dia: number
  medioPago: MedioServicio
  cuentaId: string | null
  /** null = va a la línea «Servicios fijos» del mes. */
  categoriaId: string | null
  activo: boolean
  /** Del más viejo al más nuevo. */
  montos: MontoServicio[]
}

/** Monto que vale en un mes; null si el servicio todavía no empezó. */
export function montoVigente(servicio: Servicio, periodo: string): MontoServicio | null {
  return servicio.montos.filter((m) => m.desde <= periodo).at(-1) ?? null
}

/** El próximo cambio ya programado, si hay. */
export function proximoCambio(servicio: Servicio, periodo: string): MontoServicio | null {
  return servicio.montos.find((m) => m.desde > periodo) ?? null
}

/**
 * Historial del más nuevo al más viejo, con cuánto subió cada vez.
 * `variacion` es null en el primero o si cambió la moneda.
 */
export function historialMontos(servicio: Servicio) {
  return servicio.montos
    .map((m, i) => {
      const antes = servicio.montos[i - 1]
      const comparable = antes && antes.moneda === m.moneda
      return { ...m, variacion: comparable ? (m.monto / antes.monto - 1) * 100 : null }
    })
    .reverse()
}

/** Meses desde los que puede valer un monto: el actual y los que siguen. */
export function mesesParaElegir(actual: string, cantidad = 6): string[] {
  return Array.from({ length: cantidad }, (_, i) => desplazarPeriodo(actual, i))
}

/** Cotización con la que se descuentan los servicios en dólares (igual que la base). */
export function cotizacionServicios(cotizaciones: Cotizaciones | undefined): number | null {
  return cotizaciones?.oficial?.valor ?? cotizaciones?.mep?.valor ?? null
}

/** Monto en pesos; null si es en dólares y no hay cotización. */
export function montoEnPesos(
  m: Pick<MontoServicio, 'monto' | 'moneda'>,
  cotizacion: number | null,
): number | null {
  if (m.moneda !== 'USD') return m.monto
  return cotizacion ? aPesos(m.monto, cotizacion) : null
}

/** Cada cuántos meses se cobra una suscripción. */
const MESES_FRECUENCIA: Record<string, number> = {
  MENSUAL: 1,
  BIMESTRAL: 2,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
  ANUAL: 12,
}

/** Lo que una suscripción pesa por mes: una anual cuenta como la doceava parte. */
export function suscripcionPorMes(montoEnPesos: number, frecuencia: string): number {
  return montoEnPesos / (MESES_FRECUENCIA[frecuencia] ?? 1)
}

/** Total en pesos de los servicios activos en un mes. */
export function totalServicios(
  servicios: Servicio[],
  periodo: string,
  cotizacion: number | null,
): number {
  return servicios.reduce((total, s) => {
    const m = s.activo ? montoVigente(s, periodo) : null
    return total + (m ? (montoEnPesos(m, cotizacion) ?? 0) : 0)
  }, 0)
}
