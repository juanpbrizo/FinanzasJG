/** Dólar promedio de cada mes, para pasar salarios viejos a dólares. */

export type DolarSalario = 'mep' | 'oficial' | 'blue'
export const DOLARES_SALARIO: DolarSalario[] = ['mep', 'oficial', 'blue']

const CASA: Record<DolarSalario, string> = { mep: 'bolsa', oficial: 'oficial', blue: 'blue' }

export const urlHistoriaDolar = (tipo: DolarSalario) =>
  `https://api.argentinadatos.com/v1/cotizaciones/dolares/${CASA[tipo]}`

/** Pesos por dólar (venta), promedio de cada mes 'AAAA-MM'. */
export type DolarMensual = Record<string, number>

/** Lee [{ casa, compra, venta, fecha: '2026-11-30' }, ...] y promedia por mes. */
export function leerHistoriaDolar(json: unknown): DolarMensual {
  if (!Array.isArray(json)) throw new Error('Respuesta de cotizaciones inesperada')
  const sumas: Record<string, { suma: number; dias: number }> = {}
  for (const fila of json) {
    const { fecha, venta } = (fila ?? {}) as { fecha?: unknown; venta?: unknown }
    const valor = Number(venta)
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}/.test(fecha)) continue
    if (!Number.isFinite(valor) || valor <= 0) continue
    const mes = (sumas[fecha.slice(0, 7)] ??= { suma: 0, dias: 0 })
    mes.suma += valor
    mes.dias += 1
  }
  const meses = Object.entries(sumas)
  if (!meses.length) throw new Error('La API no trajo cotizaciones')
  return Object.fromEntries(
    meses.map(([mes, { suma, dias }]) => [mes, Math.round((suma / dias) * 100) / 100]),
  )
}

/**
 * Dólar del mes. Si el mes es posterior al último dato (recién empieza) usa el
 * último; si es anterior al primero o falta en el medio, null.
 */
export function dolarDelMes(dolar: DolarMensual | undefined, periodo: string): number | null {
  if (!dolar) return null
  const mes = periodo.slice(0, 7)
  if (dolar[mes]) return dolar[mes]
  const ultimo = Object.keys(dolar).sort().at(-1)
  return ultimo && mes > ultimo ? dolar[ultimo] : null
}
