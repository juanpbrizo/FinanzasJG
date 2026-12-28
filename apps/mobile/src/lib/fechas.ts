import { hoyLocal, parseLocalDate } from '@finanzasjg/core/formatters'

export const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
export const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
]
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/** Fecha local como "2026-12-28". */
export function aIso(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

/** Suma (o resta) días a una fecha "2026-12-28". */
export function sumarDias(fecha: string, dias: number): string {
  const d = parseLocalDate(fecha)
  return aIso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias))
}

/** El año solo hace falta cuando la fecha está a más de medio año de hoy. */
function llevaAnio(fecha: string, hoy: string): boolean {
  const dias = (parseLocalDate(fecha).getTime() - parseLocalDate(hoy).getTime()) / 86_400_000
  return fecha.slice(0, 4) !== hoy.slice(0, 4) && Math.abs(dias) > 180
}

/** "28 dic", o "28 dic 2025" si es de otro año y queda lejos. */
export function fechaCorta(fecha: string, hoy = hoyLocal()): string {
  const d = parseLocalDate(fecha)
  const base = `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`
  return llevaAnio(fecha, hoy) ? `${base} ${d.getFullYear()}` : base
}

/** "Hoy", "Ayer" o la fecha corta. */
export function fechaCercana(fecha: string, hoy = hoyLocal()): string {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, -1)) return 'Ayer'
  return fechaCorta(fecha, hoy)
}

/** Título de un día en una lista: "Hoy", "Ayer" o "Jueves 17 de diciembre". */
export function tituloDia(fecha: string, hoy = hoyLocal()): string {
  const cercana = fechaCercana(fecha, hoy)
  if (cercana === 'Hoy' || cercana === 'Ayer') return cercana
  const d = parseLocalDate(fecha)
  const base = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`
  return llevaAnio(fecha, hoy) ? `${base} de ${d.getFullYear()}` : base
}

/**
 * Semanas de un mes para dibujar el calendario, de lunes a domingo.
 * Los huecos de otros meses van como null.
 */
export function semanasDelMes(periodo: string): (string | null)[][] {
  const d = parseLocalDate(periodo)
  const anio = d.getFullYear()
  const mes = d.getMonth()
  const huecos = (new Date(anio, mes, 1).getDay() + 6) % 7
  const dias = new Date(anio, mes + 1, 0).getDate()
  const celdas: (string | null)[] = Array.from({ length: huecos }, () => null)
  for (let dia = 1; dia <= dias; dia++) celdas.push(aIso(new Date(anio, mes, dia)))
  while (celdas.length % 7) celdas.push(null)
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7))
}

/** Junta filas por día, del más nuevo al más viejo, con el total de cada día. */
export function agruparPorDia<T extends { fecha: string; monto: number }>(filas: T[]) {
  const dias = new Map<string, T[]>()
  for (const f of filas) dias.set(f.fecha, [...(dias.get(f.fecha) ?? []), f])
  return [...dias.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([fecha, data]) => ({ fecha, data, total: data.reduce((s, f) => s + f.monto, 0) }))
}
