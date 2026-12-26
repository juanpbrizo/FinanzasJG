import { parseLocalDate, toPeriodo } from '../formatters'
import { calcularPrimerPeriodoImpacto } from './calcularImpacto'

export interface TarjetaParaResumen {
  id: string
  nombre: string
  dia_cierre: number
  dia_vencimiento: number
  mes_impacto_offset?: number | null
}

/** Un cargo con credito, ya con la tarjeta resuelta. */
export interface CargoCredito {
  id: string
  tarjetaId: string
  descripcion: string
  monto: number
  fecha: string
  /** Mes del presupuesto donde esta imputado (cuotas y suscripciones = mes de pago). */
  periodo: string
  tipo: 'cuota' | 'suscripcion' | 'consumo'
  cuota?: string | null
  /** Compra en cuotas o suscripcion que origino el cargo. */
  compraId?: string | null
  suscripcionId?: string | null
}

export interface ResumenTarjetaMes {
  tarjeta: TarjetaParaResumen
  /** Mes en que se paga ("2027-01-01"). */
  periodoPago: string
  /** Fecha de vencimiento ("2027-01-05"), ajustada a meses cortos. */
  vencimiento: string
  total: number
  cargos: CargoCredito[]
  /** Marcado como pagado por el usuario. */
  pagado: boolean
}

/** Clave de un resumen pagado: tarjeta y mes de pago. */
export function claveResumen(tarjetaId: string, periodoPago: string): string {
  return `${tarjetaId}|${periodoPago}`
}

/** Fecha de vencimiento de un mes de pago; el 31 en febrero pasa al ultimo dia. */
export function fechaVencimiento(periodoPago: string, diaVencimiento: number): string {
  const d = parseLocalDate(periodoPago)
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  const dia = Math.min(diaVencimiento, ultimo)
  return `${periodoPago.slice(0, 8)}${String(dia).padStart(2, '0')}`
}

/**
 * Mes en que se paga un cargo. Las cuotas y suscripciones ya estan imputadas al
 * mes de pago; un consumo en un pago se paga segun el cierre de la tarjeta.
 */
export function periodoDePago(cargo: CargoCredito, tarjeta: TarjetaParaResumen): string {
  if (cargo.tipo !== 'consumo') return cargo.periodo
  const offset = Number.isInteger(tarjeta.mes_impacto_offset)
    ? Number(tarjeta.mes_impacto_offset)
    : 1
  return toPeriodo(calcularPrimerPeriodoImpacto(cargo.fecha, tarjeta.dia_cierre, offset))
}

/**
 * F4: arma el resumen a pagar de cada tarjeta y mes, y devuelve por tarjeta el
 * proximo resumen que todavia no vencio (y el siguiente, para anticipar).
 */
export function armarResumenes(
  tarjetas: TarjetaParaResumen[],
  cargos: CargoCredito[],
  hoy: string,
  pagados: ReadonlySet<string> = new Set(),
): {
  tarjeta: TarjetaParaResumen
  proximo: ResumenTarjetaMes | null
  siguiente: ResumenTarjetaMes | null
}[] {
  return tarjetas.map((tarjeta) => {
    const porMes = new Map<string, CargoCredito[]>()
    for (const c of cargos) {
      if (c.tarjetaId !== tarjeta.id) continue
      const p = periodoDePago(c, tarjeta)
      porMes.set(p, [...(porMes.get(p) ?? []), c])
    }
    const resumenes = [...porMes.entries()]
      .map(([periodoPago, lista]) => ({
        tarjeta,
        periodoPago,
        vencimiento: fechaVencimiento(periodoPago, tarjeta.dia_vencimiento),
        total: lista.reduce((s, c) => s + c.monto, 0),
        cargos: [...lista].sort((a, b) => b.monto - a.monto),
        pagado: pagados.has(claveResumen(tarjeta.id, periodoPago)),
      }))
      .filter((r) => r.vencimiento >= hoy)
      .sort((a, b) => a.periodoPago.localeCompare(b.periodoPago))
    return { tarjeta, proximo: resumenes[0] ?? null, siguiente: resumenes[1] ?? null }
  })
}

/** El primer resumen que falta pagar, para mostrar "A pagar el ...". */
export function resumenPendiente(r: {
  proximo: ResumenTarjetaMes | null
  siguiente: ResumenTarjetaMes | null
}): ResumenTarjetaMes | null {
  if (r.proximo && !r.proximo.pagado) return r.proximo
  if (r.siguiente && !r.siguiente.pagado) return r.siguiente
  return null
}
