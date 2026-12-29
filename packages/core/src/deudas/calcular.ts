import { pesosDelPase } from '../frascos/calcular'
import { formatEnMoneda, type Moneda } from '../moneda/cotizaciones'
import { estadoFondo, fondosVigentes, type FondoConMovimientos } from '../presupuesto/estadoFondo'
import { faltanteDelFondo, SIN_ASIGNAR, type OrigenPlata } from '../presupuesto/moverPlata'

export interface Deuda {
  id: string
  nombre: string
  moneda: Moneda
  /** Lo que falta pagar, en la moneda de la deuda. */
  saldo: number
  pagado: number
  /** Fondo de la plantilla que le separa plata cada mes. */
  fondoPlantillaId: string | null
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
        : 'Todavía no registraste pagos.',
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

type FondoDelMes = FondoConMovimientos & { id: string; plantilla_id?: string | null }

/** La deuda a la que un fondo del mes le separa plata. */
export function deudaDelFondo(
  fondo: { plantilla_id?: string | null } | null | undefined,
  deudas: Deuda[] | null | undefined,
): Deuda | undefined {
  if (!fondo?.plantilla_id) return undefined
  return deudas?.find((d) => d.fondoPlantillaId === fondo.plantilla_id)
}

/** De donde conviene que salga el pago: de lo separado en su fondo, si tiene. */
export function origenDelPago(
  deuda: Deuda | undefined,
  fondos: FondoDelMes[] | null | undefined,
): string {
  const fondo = deuda?.fondoPlantillaId
    ? fondosVigentes(fondos).find((f) => f.plantilla_id === deuda.fondoPlantillaId)
    : undefined
  return fondo && estadoFondo(fondo).disponible > 0 ? fondo.id : SIN_ASIGNAR
}

/**
 * Fondos a los que tiene sentido pasarles plata. A una deuda se le paga, que ademas
 * la baja; su fondo solo recibe plata si esta pasado.
 */
export function fondosParaPasarPlata<F extends FondoDelMes>(
  fondos: F[] | null | undefined,
  deudas: Deuda[] | null | undefined,
): F[] {
  return fondosVigentes(fondos).filter((f) => !deudaDelFondo(f, deudas) || faltanteDelFondo(f) > 0)
}

/** Fondos de deuda de la plantilla que todavia no dicen cuanto se debe. */
export function fondosSinDeuda<F extends { id: string; tipo: string }>(
  plantilla: F[] | null | undefined,
  deudas: Deuda[] | null | undefined,
): F[] {
  return (plantilla ?? []).filter(
    (f) => f.tipo === 'deuda' && !deudas?.some((d) => d.fondoPlantillaId === f.id),
  )
}

/** Cuentas desde las que se puede pagar: una en dolares solo paga dolares. */
export function cuentasParaPagar<C extends { activa: boolean; moneda: string }>(
  cuentas: C[] | null | undefined,
  moneda: Moneda | undefined,
): C[] {
  return (cuentas ?? []).filter((c) => c.activa && (moneda === 'USD' || c.moneda === 'ARS'))
}
