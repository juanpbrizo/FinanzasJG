import type { InflacionMensual } from './ipc'

/**
 * Inflación de Estados Unidos: índice CPI-U mensual del BLS, publicado como CSV
 * en github.com/datasets/cpi-us (columnas Date, Index, Inflation).
 */
export const URL_CPI_USA = 'https://raw.githubusercontent.com/datasets/cpi-us/main/data/cpiai.csv'

/**
 * Inflación mensual a partir del índice. Si falta un mes (en octubre de 2025 no
 * se publicó), lo que subió se reparte entre los meses del hueco.
 */
export function leerCpiUsa(csv: string): InflacionMensual {
  const indices = csv
    .split(/\r?\n/)
    .map((linea) => linea.split(','))
    .filter(([fecha, indice]) => /^\d{4}-\d{2}/.test(fecha) && Number(indice) > 0)
    .map(([fecha, indice]) => {
      const [anio, mes] = fecha.split('-').map(Number)
      return { mes: anio * 12 + mes - 1, indice: Number(indice) }
    })
    .sort((a, b) => a.mes - b.mes)
  const salida: InflacionMensual = {}
  for (let i = 1; i < indices.length; i++) {
    const [antes, ahora] = [indices[i - 1], indices[i]]
    const meses = ahora.mes - antes.mes
    const tasa = ((ahora.indice / antes.indice) ** (1 / meses) - 1) * 100
    for (let m = antes.mes + 1; m <= ahora.mes; m++) {
      salida[`${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`] = tasa
    }
  }
  if (!Object.keys(salida).length) throw new Error('No llegaron datos de inflación de EE. UU.')
  return salida
}
