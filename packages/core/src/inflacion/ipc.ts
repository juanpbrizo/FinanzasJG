/**
 * A3: pesos constantes. Con la inflación mensual del INDEC (vía
 * api.argentinadatos.com) se lleva cada monto a pesos de un mes base.
 */

export const URL_INFLACION = 'https://api.argentinadatos.com/v1/finanzas/indices/inflacion'

/** Inflación mensual en %, por mes 'AAAA-MM'. */
export type InflacionMensual = Record<string, number>

/** Lee la respuesta de la API: [{ fecha: '2026-11-30', valor: 1.5 }, ...]. */
export function leerInflacion(json: unknown): InflacionMensual {
  if (!Array.isArray(json)) throw new Error('Respuesta de inflación inesperada')
  const salida: InflacionMensual = {}
  for (const fila of json) {
    const fecha = (fila as { fecha?: unknown })?.fecha
    const valor = Number((fila as { valor?: unknown })?.valor)
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}/.test(fecha) || !Number.isFinite(valor)) {
      continue
    }
    salida[fecha.slice(0, 7)] = valor
  }
  if (!Object.keys(salida).length) throw new Error('La API no trajo datos de inflación')
  return salida
}

/** 'AAAA-MM' del mes siguiente. */
function mesSiguiente(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

export interface Ajuste {
  /** Multiplicador por periodo ('AAAA-MM-01'): monto × factor = pesos del mes base. */
  factores: Record<string, number>
  /** Meses que no tienen dato todavía y se estimaron con el último publicado. */
  estimados: string[]
}

/**
 * Factor para llevar los montos de cada periodo a pesos del mes base: el
 * producto de (1 + inflación) de los meses posteriores al periodo hasta el
 * base inclusive. El INDEC publica con un mes de atraso; los meses sin dato
 * usan la última inflación publicada y se informan en `estimados`.
 */
export function factoresPesosDeHoy(
  periodos: string[],
  inflacion: InflacionMensual,
  periodoBase: string,
): Ajuste {
  const base = periodoBase.slice(0, 7)
  const conDato = Object.keys(inflacion).sort()
  const ultimo = conDato.length ? inflacion[conDato[conDato.length - 1]] : 0
  const estimados = new Set<string>()
  const factores: Record<string, number> = {}

  for (const periodo of periodos) {
    let mes = periodo.slice(0, 7)
    let factor = 1
    while (mes < base) {
      mes = mesSiguiente(mes)
      let tasa = inflacion[mes]
      if (tasa === undefined) {
        tasa = ultimo
        estimados.add(mes)
      }
      factor *= 1 + tasa / 100
    }
    factores[periodo] = factor
  }
  return { factores, estimados: [...estimados].sort() }
}
