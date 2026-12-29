import { parseLocalDate } from '../formatters'
import { factoresPesosDeHoy, type InflacionMensual } from '../inflacion/ipc'
import { formatEnMoneda, type Moneda } from '../moneda/cotizaciones'

/** Cada cuantos meses se suma el interes al capital. */
export type Capitalizacion = 1 | 3 | 6 | 12

export const CAPITALIZACIONES: [Capitalizacion, string][] = [
  [1, 'Todos los meses'],
  [3, 'Cada 3 meses'],
  [6, 'Cada 6 meses'],
  [12, 'Una vez al año'],
]

/** Plazos de la proyeccion, en años. */
export const PLAZOS = [5, 10, 15, 20, 25, 30, 40, 50]

export interface Inversion {
  id: string
  nombre: string
  moneda: Moneda
  /** TNA que se espera, en porcentaje. */
  tna: number
  capitalizacion: Capitalizacion
  /** Lo que ya estaba invertido al empezar. */
  capitalInicial: number
  fechaInicio: string
  /** null = aporte manual. */
  aporteAutomatico: number | null
  /** Ultimo ajuste (o capital inicial) mas lo que entro y salio despues. */
  capital: number
  /** Cuantas veces se invirtio o se retiro. */
  movimientos: number
  fechaAjuste: string | null
}

/** Plata que entro (positivo) o salio (negativo), en la moneda de la inversion. */
export interface Flujo {
  fecha: string
  creado: string
  monto: number
}

/** Cuanto valia la inversion un dia. */
export interface Valuacion {
  fecha: string
  creado: string
  capital: number
}

const centavos = (n: number) => Math.round(n * 100) / 100
const UN_DIA = 1000 * 60 * 60 * 24

// ---------------------------------------------------------------------------
// Proyeccion
// ---------------------------------------------------------------------------

export interface OpcionProyeccion {
  capital: number
  /** Se suma al final de cada mes. */
  aporteMensual: number
  /** En porcentaje. */
  tna: number
  capitalizacion: Capitalizacion
}

export interface PuntoProyeccion {
  anio: number
  /** Lo que habria. */
  total: number
  /** Lo que se puso: el capital de hoy mas los aportes. */
  puesto: number
}

/**
 * Interes compuesto, año por año. El interes se junta mes a mes y se suma al
 * capital cada `capitalizacion` meses. Con `inflacionAnual` (en %) todo queda
 * en plata de hoy; los aportes son siempre del mismo monto, no se actualizan.
 */
export function proyectar(
  { capital, aporteMensual, tna, capitalizacion }: OpcionProyeccion,
  anios: number,
  inflacionAnual = 0,
): PuntoProyeccion[] {
  const precios = (mes: number) => (1 + inflacionAnual / 100) ** (mes / 12)
  const puntos: PuntoProyeccion[] = [{ anio: 0, total: capital, puesto: capital }]
  let saldo = capital
  let interes = 0
  let puesto = capital
  for (let mes = 1; mes <= anios * 12; mes++) {
    interes += (saldo * tna) / 1200
    if (mes % capitalizacion === 0) {
      saldo += interes
      interes = 0
    }
    saldo += aporteMensual
    puesto += aporteMensual / precios(mes)
    if (mes % 12 === 0) puntos.push({ anio: mes / 12, total: saldo / precios(mes), puesto })
  }
  return puntos
}

/** Tasa efectiva anual (en %) a TNA (en %), segun cada cuanto se suma el interes. */
export function tnaDesdeAnual(anual: number, capitalizacion: Capitalizacion): number {
  const veces = 12 / capitalizacion
  return veces * ((1 + anual / 100) ** (1 / veces) - 1) * 100
}

/** TNA (en %) a tasa efectiva anual (en %). */
export function anualDesdeTna(tna: number, capitalizacion: Capitalizacion): number {
  const veces = 12 / capitalizacion
  return ((1 + tna / 100 / veces) ** veces - 1) * 100
}

// ---------------------------------------------------------------------------
// Rendimiento real
// ---------------------------------------------------------------------------

const diasEntre = (desde: string, hasta: string) =>
  Math.round((parseLocalDate(hasta).getTime() - parseLocalDate(desde).getTime()) / UN_DIA)

/** Años entre dos fechas: los enteros por calendario y el resto por dias. */
function aniosEntre(desde: string, hasta: string): number {
  const [anio, mes, dia] = desde.split('-').map(Number)
  const aniversario = (n: number) => new Date(anio + n, mes - 1, dia).getTime()
  const fin = parseLocalDate(hasta).getTime()
  let enteros = parseLocalDate(hasta).getFullYear() - anio
  if (aniversario(enteros) > fin) enteros--
  const inicio = aniversario(enteros)
  return enteros + (fin - inicio) / (aniversario(enteros + 1) - inicio)
}

export interface Rendimiento {
  desde: string
  hasta: string
  dias: number
  /** Lo que habia al empezar mas lo que se puso (menos lo que se retiro). */
  puesto: number
  final: number
  ganancia: number
  /** Cuanto rinde por año, en %. null si pasó menos de un mes o no se puede calcular. */
  anual: number | null
  /** La TNA que da ese rendimiento. */
  tna: number | null
}

/**
 * Tasa anual con la que lo puesto, contando cuanto tiempo estuvo cada aporte,
 * llega al valor final. null si ninguna tasa lo explica.
 */
function tasaAnual(aportes: { anios: number; monto: number }[], final: number): number | null {
  const diferencia = (tasa: number) =>
    aportes.reduce((suma, a) => suma + a.monto * (1 + tasa) ** a.anios, 0) - final
  let baja = -1
  let alta = 1
  if (!(diferencia(baja) <= 0)) return null
  while (diferencia(alta) < 0) {
    alta *= 4
    if (alta > 1e6) return null
  }
  for (let i = 0; i < 200; i++) {
    const media = (baja + alta) / 2
    if (diferencia(media) < 0) baja = media
    else alta = media
  }
  return ((baja + alta) / 2) * 100
}

const despues = (a: { fecha: string; creado: string }, b: { fecha: string; creado: string }) =>
  a.fecha > b.fecha || (a.fecha === b.fecha && Date.parse(a.creado) > Date.parse(b.creado))

/** Cuanto rindio entre dos valuaciones. Con `inflacion`, en plata de la fecha final. */
export function rendimientoEntre(
  inicio: Valuacion,
  fin: Valuacion,
  flujos: Flujo[],
  capitalizacion: Capitalizacion,
  inflacion?: InflacionMensual,
): Rendimiento {
  const delTramo = flujos.filter((f) => despues(f, inicio) && !despues(f, fin))
  const aportes = [
    ...(inicio.capital > 0 ? [{ fecha: inicio.fecha, monto: inicio.capital }] : []),
    ...delTramo,
  ].map(({ fecha, monto }) => ({ fecha, monto }))
  if (inflacion) {
    const { factores } = factoresPesosDeHoy(
      aportes.map((a) => a.fecha),
      inflacion,
      fin.fecha,
    )
    for (const a of aportes) a.monto *= factores[a.fecha]
  }
  // Sin capital al empezar, el tiempo corre desde el primer aporte.
  const desde = aportes.reduce((min, a) => (a.fecha < min ? a.fecha : min), fin.fecha)
  const dias = diasEntre(desde, fin.fecha)
  const puesto = centavos(aportes.reduce((suma, a) => suma + a.monto, 0))
  const anual =
    dias < 30
      ? null
      : tasaAnual(
          aportes.map((a) => ({ monto: a.monto, anios: aniosEntre(a.fecha, fin.fecha) })),
          fin.capital,
        )
  return {
    desde,
    hasta: fin.fecha,
    dias,
    puesto,
    final: fin.capital,
    ganancia: centavos(fin.capital - puesto),
    anual,
    tna: anual === null ? null : tnaDesdeAnual(anual, capitalizacion),
  }
}

/**
 * Lo que rindio de verdad una inversion segun sus ajustes; null si no tiene.
 * `ultimo` mide el ultimo año (o desde el principio, si todavia no paso uno).
 */
export function rendimientoReal(
  inversion: Pick<Inversion, 'capitalInicial' | 'fechaInicio' | 'capitalizacion'>,
  ajustes: Valuacion[],
  flujos: Flujo[],
  inflacion?: InflacionMensual,
) {
  if (!ajustes.length) return null
  const orden = [...ajustes].sort((a, b) => (despues(a, b) ? 1 : -1))
  const primero = flujos.reduce((min, f) => (f.fecha < min ? f.fecha : min), inversion.fechaInicio)
  const valuaciones: Valuacion[] = [
    {
      fecha: inversion.capitalInicial > 0 ? inversion.fechaInicio : primero,
      creado: '1970-01-01T00:00:00Z',
      capital: inversion.capitalInicial,
    },
    ...orden,
  ]
  const fin = orden[orden.length - 1]
  const medir = (desde: Valuacion, hasta: Valuacion) =>
    rendimientoEntre(desde, hasta, flujos, inversion.capitalizacion, inflacion)
  // Un ajuste hecho unos dias antes del año igual cierra el año.
  const haceUnAnio = valuaciones.filter((v) => diasEntre(v.fecha, fin.fecha) >= 350).pop()
  return {
    ultimo: medir(haceUnAnio ?? valuaciones[0], fin),
    total: medir(valuaciones[0], fin),
    tramos: orden.map((v, i) => medir(valuaciones[i], v)),
  }
}

/** Lo puesto hasta hoy (menos lo retirado) y lo ganado, segun el ultimo ajuste. */
export function puestoYGanado(
  inversion: Pick<Inversion, 'capitalInicial' | 'capital'>,
  flujos: Flujo[],
) {
  const puesto = centavos(flujos.reduce((suma, f) => suma + f.monto, inversion.capitalInicial))
  return { puesto, ganado: centavos(inversion.capital - puesto) }
}

/** Total invertido, por moneda. */
export function totalInvertido(inversiones: Pick<Inversion, 'moneda' | 'capital'>[]) {
  const total: Record<Moneda, number> = { ARS: 0, USD: 0 }
  for (const i of inversiones) total[i.moneda] = centavos(total[i.moneda] + i.capital)
  return total
}

// ---------------------------------------------------------------------------
// Inflacion y textos
// ---------------------------------------------------------------------------

/** Inflacion acumulada (en %) de los ultimos 12 meses publicados y cual fue el ultimo. */
export function inflacionUltimoAnio(inflacion: InflacionMensual) {
  const meses = Object.keys(inflacion).sort().slice(-12)
  if (!meses.length) return null
  const acumulada = meses.reduce((factor, mes) => factor * (1 + inflacion[mes] / 100), 1)
  return {
    anual: (acumulada ** (12 / meses.length) - 1) * 100,
    ultimoMes: meses[meses.length - 1],
  }
}

/** 9.7617 -> "9,76 %" */
export function formatTasa(tasa: number): string {
  return `${tasa.toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`
}

const ESCALAS: [number, string][] = [
  [1e12, ' billones'],
  [1e6, ' M'],
  [1e3, ' mil'],
]

/** Montos grandes en poco espacio: "$ 12,3 M", "USD 950". */
export function formatCompacto(moneda: Moneda, monto: number): string {
  const simbolo = moneda === 'USD' ? 'USD' : '$'
  const absoluto = Math.abs(monto)
  const signo = monto < 0 ? '−' : ''
  if (absoluto >= 1e18) return `${signo}${simbolo} más de un trillón`
  const [divisor, sufijo] = ESCALAS.find(([minimo]) => absoluto >= minimo) ?? [1, '']
  const numero = (absoluto / divisor).toLocaleString('es-AR', {
    maximumFractionDigits: divisor === 1 || absoluto / divisor >= 100 ? 0 : 1,
  })
  return `${signo}${simbolo} ${numero}${sufijo}`
}

/** El monto entero si es legible; si no, resumido. */
export function formatProyectado(moneda: Moneda, monto: number): string {
  return Math.abs(monto) >= 1e10 ? formatCompacto(moneda, monto) : formatEnMoneda(moneda, monto)
}

/** Mensaje de error de una opcion del simulador, o null si se puede proyectar. */
export function errorDeSimulacion(o: OpcionProyeccion): string | null {
  if (!(o.capital >= 0) || !(o.aporteMensual >= 0)) return 'Revisá los montos.'
  if (!(o.tna >= 0 && o.tna <= 1000)) return 'La TNA tiene que estar entre 0 y 1000 %.'
  if (o.capital === 0 && o.aporteMensual === 0)
    return 'Poné un capital inicial o un aporte por mes.'
  return null
}

/** Una linea del grafico. */
export interface Curva {
  clave: 'estimada' | 'real' | 'a' | 'b'
  nombre: string
  puntos: PuntoProyeccion[]
}

/** Las dos curvas de una inversion: con la TNA que se espera y con la que dio de verdad. */
export function curvasDeInversion(
  inversion: Inversion,
  tnaReal: number | null | undefined,
  { anios, conAporte, inflacion }: { anios: number; conAporte: boolean; inflacion: number },
): Curva[] {
  const curva = (clave: Curva['clave'], nombre: string, tna: number): Curva => ({
    clave,
    nombre: `${nombre} (${formatTasa(tna)})`,
    puntos: proyectar(
      {
        capital: inversion.capital,
        aporteMensual: conAporte ? (inversion.aporteAutomatico ?? 0) : 0,
        tna,
        capitalizacion: inversion.capitalizacion,
      },
      anios,
      inflacion,
    ),
  })
  return [
    curva('estimada', 'TNA estimada', inversion.tna),
    ...(tnaReal === null || tnaReal === undefined ? [] : [curva('real', 'TNA real', tnaReal)]),
  ]
}

/** El rendimiento en una frase. */
export function fraseRendimiento(r: Rendimiento): string {
  if (r.dias < 30) return 'Pasó menos de un mes: todavía es pronto para calcular la TNA.'
  if (r.anual === null || r.tna === null)
    return 'Con estos movimientos no se puede calcular la TNA.'
  const enElAnio = r.dias >= 350 && r.dias <= 380
  return `${enElAnio ? 'En el año rindió' : 'Rindió, por año,'} ${formatTasa(r.anual)}. TNA real: ${formatTasa(r.tna)}.`
}
