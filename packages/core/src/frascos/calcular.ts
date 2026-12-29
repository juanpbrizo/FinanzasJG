import { formatMonthLabel } from '../formatters'
import { calcularMeta } from '../metas/calcular'
import { aPesos, formatEnMoneda, type Moneda } from '../moneda/cotizaciones'
import type { OrigenPlata } from '../presupuesto/moverPlata'

export interface Frasco {
  id: string
  nombre: string
  moneda: Moneda
  /** null = sin tope. */
  tope: number | null
  /** Para cuando se quiere llenar (opcional). */
  fecha: string | null
  saldo: number
  /** null = aporte manual. */
  aporteAutomatico: number | null
  /** Cuantas veces se guardo o se saco plata. */
  movimientos: number
}

const centavos = (n: number) => Math.round(n * 100) / 100

/** Lo que entra hasta llegar al tope (null si no tiene tope). */
export function faltaParaElTope(frasco: Pick<Frasco, 'tope' | 'saldo'>): number | null {
  return frasco.tope === null ? null : Math.max(0, centavos(frasco.tope - frasco.saldo))
}

/** Cuanto esta lleno un frasco y una frase que ayuda a llegar. */
export function estadoFrasco(frasco: Frasco, hoy: string) {
  const aporte = frasco.aporteAutomatico ?? 0
  const automatico = aporte
    ? `Se guardan ${formatEnMoneda(frasco.moneda, aporte)} al armar cada mes.`
    : null
  if (frasco.tope === null) {
    return { porcentaje: null, lleno: false, detalle: automatico ?? 'Sin tope.' }
  }
  const e = calcularMeta({
    objetivo: frasco.tope,
    acumulado: frasco.saldo,
    fecha: frasco.fecha,
    aporteMensual: aporte,
    hoy,
  })
  let detalle = `Faltan ${formatEnMoneda(frasco.moneda, e.faltan)}.`
  if (e.alcanzada) detalle = '¡Frasco lleno!'
  else if (e.vencida) detalle = `Se pasó la fecha: ${detalle.toLowerCase()}`
  else if (e.aporteSugerido !== null && frasco.fecha)
    detalle = `Para llegar en ${formatMonthLabel(frasco.fecha)} guardá ${formatEnMoneda(frasco.moneda, e.aporteSugerido)} por mes.`
  else if (e.mesesAlRitmo !== null)
    detalle = `Faltan ${formatEnMoneda(frasco.moneda, e.faltan)}: a este ritmo, ${e.mesesAlRitmo} ${e.mesesAlRitmo === 1 ? 'mes' : 'meses'}.`
  return { porcentaje: e.porcentaje, lleno: e.alcanzada, detalle }
}

/** Total ahorrado, por moneda. */
export function totalEnFrascos(frascos: Pick<Frasco, 'moneda' | 'saldo'>[]) {
  const total: Record<Moneda, number> = { ARS: 0, USD: 0 }
  for (const f of frascos) total[f.moneda] = centavos(total[f.moneda] + f.saldo)
  return total
}

/** Lo que sale (o vuelve) en pesos; null si falta la cotizacion. */
export function pesosDelPase(moneda: Moneda, monto: number, cotizacion: number): number | null {
  if (moneda === 'ARS') return monto
  return monto > 0 && cotizacion > 0 ? aPesos(monto, cotizacion) : null
}

export interface Pase {
  sentido: 'guardar' | 'sacar'
  /** En la moneda del frasco. */
  monto: number
  cotizacion: number
  /** De donde sale la plata al guardar. */
  origen: OrigenPlata | undefined
}

/** Mensaje de error de un pase, o null si se puede hacer. */
export function errorDelPase(
  frasco: Pick<Frasco, 'nombre' | 'moneda' | 'saldo'> | undefined,
  pase: Pase,
): string | null {
  if (!frasco) return 'Elegí un frasco.'
  if (!Number.isFinite(pase.monto) || pase.monto <= 0) return 'El monto debe ser mayor a 0.'
  const pesos = pesosDelPase(frasco.moneda, pase.monto, pase.cotizacion)
  if (pesos === null) return 'Falta la cotización del dólar.'
  if (pase.sentido === 'sacar') {
    return pase.monto > frasco.saldo
      ? `En ${frasco.nombre} hay ${formatEnMoneda(frasco.moneda, frasco.saldo)}.`
      : null
  }
  if (!pase.origen) return 'Elegí de dónde sale la plata.'
  if (pesos > pase.origen.disponible)
    return `No alcanza: en ${pase.origen.nombre} hay ${formatEnMoneda('ARS', pase.origen.disponible)}.`
  return null
}

/** Cuanto se pasa del tope un monto a guardar; null si entra. */
export function excesoDelTope(frasco: Frasco | undefined, monto: number) {
  const falta = frasco ? faltaParaElTope(frasco) : null
  if (!frasco || falta === null || !(monto > falta)) return null
  return { falta, topeNuevo: centavos(frasco.saldo + monto) }
}
