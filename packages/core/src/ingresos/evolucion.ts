import { desplazarPeriodo } from '../formatters'
import { factoresPesosDeHoy, type InflacionMensual } from '../inflacion/ipc'
import { dolarDelMes, type DolarMensual } from './dolarMensual'

export interface IngresoDeHistoria {
  periodo: string
  monto: number
  moneda: string
  monto_original: number | null
  es_fijo: boolean
}
export interface SalarioAnterior {
  periodo: string
  monto: number
  moneda: string
}
export interface GastoDelMes {
  periodo: string
  gastado: number
}

export interface MesIngresos {
  periodo: string
  /** Ingresos fijos en pesos; null si ese mes no hay salario (o falta el dólar para pasarlo). */
  salario: number | null
  salarioUsd: number | null
  /** Ingresos variables en pesos; null si el mes no está armado en la app. */
  extras: number | null
  extrasUsd: number | null
  /** null si no hay gastos cargados. */
  gastado: number | null
  /** El salario se cargó a mano solo para la evolución. */
  soloHistoria: boolean
}

const centavos = (n: number) => Math.round(n * 100) / 100

/** Junta ingresos, salarios viejos y gastos en una fila por mes, hasta el mes actual. */
export function armarMeses(datos: {
  ingresos: IngresoDeHistoria[]
  anteriores: SalarioAnterior[]
  gastos: GastoDelMes[]
  dolar: DolarMensual | undefined
  actual: string
}): MesIngresos[] {
  const { ingresos, anteriores, gastos, dolar, actual } = datos
  const porMes = <T extends { periodo: string }>(filas: T[]) => {
    const mapa = new Map<string, T[]>()
    for (const f of filas) mapa.set(f.periodo, [...(mapa.get(f.periodo) ?? []), f])
    return mapa
  }
  const ingresosDe = porMes(ingresos)
  const gastosDe = porMes(gastos)
  const anterioresDe = porMes(anteriores)
  const periodos = [...new Set([ingresosDe, gastosDe, anterioresDe].flatMap((m) => [...m.keys()]))]
    .filter((p) => p <= actual)
    .sort()

  return periodos.map((periodo) => {
    const cotizacion = dolarDelMes(dolar, periodo)
    const sumar = (filas: IngresoDeHistoria[]) => {
      const pesos = filas.reduce((s, i) => s + i.monto, 0)
      // Lo cobrado en dólares cuenta como tal; solo se convierte lo cobrado en pesos.
      const enPesos = filas.filter((i) => i.moneda !== 'USD').reduce((s, i) => s + i.monto, 0)
      const enDolares = filas.reduce(
        (s, i) => s + (i.moneda === 'USD' ? (i.monto_original ?? 0) : 0),
        0,
      )
      const usd = enPesos === 0 ? enDolares : cotizacion ? enDolares + enPesos / cotizacion : null
      return { pesos: centavos(pesos), usd: usd === null ? null : centavos(usd) }
    }

    const filas = ingresosDe.get(periodo) ?? []
    const fijos = filas.filter((i) => i.es_fijo)
    const armado = gastosDe.has(periodo) || filas.length > 0
    const extras = sumar(filas.filter((i) => !i.es_fijo))
    const gastado = (gastosDe.get(periodo) ?? []).reduce((s, g) => s + g.gastado, 0)

    let salario: number | null = null
    let salarioUsd: number | null = null
    let soloHistoria = false
    const [viejo] = anterioresDe.get(periodo) ?? []
    if (fijos.length) {
      const total = sumar(fijos)
      salario = total.pesos
      salarioUsd = total.usd
    } else if (viejo) {
      soloHistoria = true
      if (viejo.moneda === 'USD') {
        salarioUsd = viejo.monto
        salario = cotizacion ? centavos(viejo.monto * cotizacion) : null
      } else {
        salario = viejo.monto
        salarioUsd = cotizacion ? centavos(viejo.monto / cotizacion) : null
      }
    }

    return {
      periodo,
      salario,
      salarioUsd,
      extras: armado ? extras.pesos : null,
      extrasUsd: armado ? extras.usd : null,
      gastado: gastado > 0 ? gastado : null,
      soloHistoria,
    }
  })
}

/** Últimos `cantidad` meses de calendario; null = todos. */
export function ultimosMeses<T extends { periodo: string }>(
  meses: T[],
  cantidad: number | null,
  actual: string,
): T[] {
  if (cantidad === null) return meses
  const desde = desplazarPeriodo(actual, 1 - cantidad)
  return meses.filter((m) => m.periodo >= desde)
}

export type Resultado = 'ganaste' | 'empataste' | 'perdiste'

/** Menos de 1 % para cualquier lado se considera empate. */
export function resultado(porcentaje: number): Resultado {
  if (porcentaje >= 1) return 'ganaste'
  if (porcentaje <= -1) return 'perdiste'
  return 'empataste'
}

/** Cuánto creció `subio` por encima (o por debajo) de `referencia`, en %. */
const diferencia = (subio: number, referencia: number) => (subio / referencia - 1) * 100

export interface FilaInflacion {
  periodo: string
  salario: number
  /** Lo que habría que cobrar para comprar lo mismo que en el primer mes. */
  paraEmpatar: number
  /** El salario en pesos del último mes. */
  enPesosDeHoy: number
  /** Diferencia de poder de compra contra el primer mes, en %. */
  diferencia: number
}

export interface ContraInflacion {
  filas: FilaInflacion[]
  desde: string
  hasta: string
  subioSalario: number
  subioInflacion: number
  diferencia: number
  resultado: Resultado
  /** Meses sin dato publicado, estimados con la última inflación. */
  estimados: string[]
}

/** Salario contra el IPC, tomando como base el primer mes con salario. Null con menos de 2. */
export function compararConInflacion(
  meses: MesIngresos[],
  inflacion: InflacionMensual,
): ContraInflacion | null {
  const conSalario = meses.filter((m) => m.salario !== null) as (MesIngresos & {
    salario: number
  })[]
  if (conSalario.length < 2) return null
  const primero = conSalario[0]
  const ultimo = conSalario[conSalario.length - 1]
  const { factores, estimados } = factoresPesosDeHoy(
    conSalario.map((m) => m.periodo),
    inflacion,
    ultimo.periodo,
  )
  const total = factores[primero.periodo]
  const filas = conSalario.map((m) => {
    const paraEmpatar = (primero.salario * total) / factores[m.periodo]
    return {
      periodo: m.periodo,
      salario: m.salario,
      paraEmpatar: centavos(paraEmpatar),
      enPesosDeHoy: centavos(m.salario * factores[m.periodo]),
      diferencia: diferencia(m.salario, paraEmpatar),
    }
  })
  const final = filas[filas.length - 1].diferencia
  return {
    filas,
    desde: primero.periodo,
    hasta: ultimo.periodo,
    subioSalario: diferencia(ultimo.salario, primero.salario),
    subioInflacion: (total - 1) * 100,
    diferencia: final,
    resultado: resultado(final),
    estimados,
  }
}

const VENTANA = 3

export interface FilaGastos {
  periodo: string
  /** Promedios de 3 meses, en pesos. */
  salario: number
  gastado: number
  /** Cuánto subió cada uno desde la primera fila, en %. */
  subioSalario: number
  subioGastos: number
}

export interface ContraGastos {
  filas: FilaGastos[]
  desde: string
  hasta: string
  subioSalario: number
  subioGastos: number
  diferencia: number
  resultado: Resultado
}

/**
 * Salario contra la suba de los propios gastos. Los dos se promedian de a 3
 * meses seguidos, para que un mes raro no cambie el resultado, y el mes en
 * curso queda afuera porque todavía le faltan gastos. Null si no hay al menos
 * dos promedios (4 meses completos y seguidos).
 */
export function compararConGastos(meses: MesIngresos[], actual: string): ContraGastos | null {
  const completos = new Map(
    meses
      .filter((m) => m.periodo < actual && m.salario !== null && m.gastado !== null)
      .map((m) => [m.periodo, m]),
  )
  const promedios: { periodo: string; salario: number; gastado: number }[] = []
  for (const periodo of completos.keys()) {
    const tramo = Array.from({ length: VENTANA }, (_, i) =>
      completos.get(desplazarPeriodo(periodo, -i)),
    )
    if (tramo.some((m) => !m)) continue
    promedios.push({
      periodo,
      salario: tramo.reduce((s, m) => s + m!.salario!, 0) / VENTANA,
      gastado: tramo.reduce((s, m) => s + m!.gastado!, 0) / VENTANA,
    })
  }
  if (promedios.length < 2) return null

  const base = promedios[0]
  const filas = promedios.map((p) => ({
    ...p,
    subioSalario: diferencia(p.salario, base.salario),
    subioGastos: diferencia(p.gastado, base.gastado),
  }))
  const ultima = filas[filas.length - 1]
  const final = diferencia(ultima.salario / base.salario, ultima.gastado / base.gastado)
  return {
    filas,
    desde: base.periodo,
    hasta: ultima.periodo,
    subioSalario: ultima.subioSalario,
    subioGastos: ultima.subioGastos,
    diferencia: final,
    resultado: resultado(final),
  }
}

/** Cambio del salario contra el mes anterior con salario, en %; null en el primero. */
export function cambiosDeSalario(meses: MesIngresos[]): Record<string, number | null> {
  const cambios: Record<string, number | null> = {}
  let previo: number | null = null
  for (const m of meses) {
    if (m.salario === null) continue
    cambios[m.periodo] = previo === null ? null : diferencia(m.salario, previo)
    previo = m.salario
  }
  return cambios
}

/** Marcas "redondas" para el eje de un gráfico de líneas. */
export function escala(valores: number[]): number[] {
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1]
  const rango = max - min || Math.abs(max) || 1
  const bruto = rango / 3
  const potencia = 10 ** Math.floor(Math.log10(bruto))
  const paso = [1, 2, 2.5, 5, 10].map((f) => f * potencia).find((p) => p >= bruto)!
  const desde = Math.floor(min / paso)
  const hasta = Math.max(Math.ceil(max / paso), desde + 1)
  return Array.from({ length: hasta - desde + 1 }, (_, i) => (desde + i) * paso)
}

const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

/** 12.34 -> "12,3 %" */
export const formatPorcentaje = (n: number) => `${numero.format(Math.abs(n) < 0.05 ? 0 : n)} %`
/** 12.34 -> "+12,3 %" */
export const formatCambio = (n: number) => `${n >= 0.05 ? '+' : ''}${formatPorcentaje(n)}`

/** "Le ganaste 3,2 % a la inflación" y sus variantes. */
export function fraseResultado(
  c: { resultado: Resultado; diferencia: number },
  rival: 'la inflación' | 'tus gastos',
): string {
  if (c.resultado === 'empataste') {
    return rival === 'la inflación' ? 'Empataste con la inflación' : 'Subió igual que tus gastos'
  }
  const cuanto = formatPorcentaje(Math.abs(c.diferencia))
  if (rival === 'la inflación') {
    return c.resultado === 'ganaste'
      ? `Tu salario compra ${cuanto} más`
      : `Tu salario compra ${cuanto} menos`
  }
  return c.resultado === 'ganaste'
    ? `Tu salario subió ${cuanto} más que tus gastos`
    : `Tu salario quedó ${cuanto} atrás de tus gastos`
}
