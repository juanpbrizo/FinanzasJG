import { desplazarPeriodo, parseLocalDate } from '../formatters'

/** Un gasto con el fondo y el mes al que pertenece. */
export interface GastoHistorico {
  periodo: string
  fondo: string
  fecha: string
  monto: number
}

export interface ComparacionFondo {
  fondo: string
  /** Lo gastado este mes hasta hoy. */
  actual: number
  /** Lo gastado el mes anterior hasta el mismo dia (comparacion justa a mitad de mes). */
  anteriorAMismaAltura: number
  /** Lo gastado en todo el mes anterior. */
  anteriorTotal: number
  /** Promedio mensual completo de los meses anteriores con datos (hasta 3). */
  promedio: number
  /** Variacion contra el mes anterior a la misma altura, en %. null si no hay base. */
  variacion: number | null
}

/**
 * A2: compara lo gastado por fondo este mes con el mes anterior (a la misma
 * altura del mes) y con el promedio de los 3 meses anteriores.
 * Los fondos se cruzan por nombre porque cada mes tiene sus propias filas.
 */
export function compararConMesesAnteriores(
  gastos: GastoHistorico[],
  periodo: string,
  hoy: Date = new Date(),
): ComparacionFondo[] {
  const anterior = desplazarPeriodo(periodo, -1)
  const previos = [1, 2, 3].map((n) => desplazarPeriodo(periodo, -n))
  const inicio = parseLocalDate(periodo)
  const esMesEnCurso =
    inicio.getFullYear() === hoy.getFullYear() && inicio.getMonth() === hoy.getMonth()
  // Para un mes ya terminado se compara el mes completo.
  const diaCorte = esMesEnCurso ? hoy.getDate() : 31

  const porFondo = new Map<string, ComparacionFondo & { porMes: Map<string, number> }>()
  const fila = (fondo: string) => {
    let f = porFondo.get(fondo)
    if (!f) {
      f = {
        fondo,
        actual: 0,
        anteriorAMismaAltura: 0,
        anteriorTotal: 0,
        promedio: 0,
        variacion: null,
        porMes: new Map(),
      }
      porFondo.set(fondo, f)
    }
    return f
  }

  for (const g of gastos) {
    const monto = Number(g.monto) || 0
    if (g.periodo === periodo) {
      fila(g.fondo).actual += monto
    } else if (previos.includes(g.periodo)) {
      const f = fila(g.fondo)
      f.porMes.set(g.periodo, (f.porMes.get(g.periodo) ?? 0) + monto)
      if (g.periodo === anterior) {
        f.anteriorTotal += monto
        if (parseLocalDate(g.fecha).getDate() <= diaCorte) f.anteriorAMismaAltura += monto
      }
    }
  }

  // Meses previos que tienen algun gasto (si el usuario es nuevo, no se cuentan meses vacios).
  const mesesConDatos = previos.filter((p) => gastos.some((g) => g.periodo === p))

  return [...porFondo.values()]
    .map(({ porMes, ...f }) => {
      const suma = mesesConDatos.reduce((s, p) => s + (porMes.get(p) ?? 0), 0)
      const promedio = mesesConDatos.length ? suma / mesesConDatos.length : 0
      const base = f.anteriorAMismaAltura
      const variacion = base > 0 ? ((f.actual - base) / base) * 100 : null
      return { ...f, promedio, variacion }
    })
    .sort((a, b) => b.actual - a.actual)
}
