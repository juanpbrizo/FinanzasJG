import { formatCurrency, parseLocalDate } from '@finanzasjg/core/formatters'
import type { ResumenTarjetaMes } from '@finanzasjg/core/tarjetas/resumenMes'

export interface AvisoVencimiento {
  id: string
  fecha: Date
  titulo: string
  cuerpo: string
}

/** Dias antes del vencimiento en que llega el aviso, y a que hora. */
const DIAS_ANTES = 2
const HORA = 10

/**
 * N1 + F4: un aviso por cada resumen sin pagar, dos dias antes del vencimiento
 * a las 10. Los que ya deberian haber llegado no se programan.
 */
export function avisosDeVencimiento(
  resumenes: { proximo: ResumenTarjetaMes | null; siguiente: ResumenTarjetaMes | null }[],
  ahora: Date,
): AvisoVencimiento[] {
  const avisos: AvisoVencimiento[] = []
  for (const r of resumenes) {
    for (const resumen of [r.proximo, r.siguiente]) {
      if (!resumen || resumen.pagado || resumen.total <= 0) continue
      const fecha = parseLocalDate(resumen.vencimiento)
      fecha.setDate(fecha.getDate() - DIAS_ANTES)
      fecha.setHours(HORA, 0, 0, 0)
      if (fecha <= ahora) continue
      avisos.push({
        id: `vencimiento-${resumen.tarjeta.id}-${resumen.periodoPago}`,
        fecha,
        titulo: `Vence la ${resumen.tarjeta.nombre} en ${DIAS_ANTES} días`,
        cuerpo: `Tenés que pagar ${formatCurrency(resumen.total)}.`,
      })
    }
  }
  return avisos
}
