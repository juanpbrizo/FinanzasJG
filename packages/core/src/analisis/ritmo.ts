import { parseLocalDate } from '../formatters'

/** Dias que tiene el mes del periodo ("2026-12-01" -> 31). */
export function diasDelMes(periodo: string): number {
  const d = parseLocalDate(periodo)
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

export interface Ritmo {
  /** Dia del mes contado como transcurrido (1..dias). */
  dia: number
  dias: number
  /** Lo que se gastaria a fin de mes si se sigue al mismo ritmo. */
  proyectado: number
  /** Proyectado sobre presupuesto, en %. Infinity si no hay presupuesto y hay gasto. */
  porcentajeProyectado: number
  /** Cuanto se puede gastar por dia, de hoy a fin de mes, sin pasarse. */
  porDiaDisponible: number
  /** 'bien' (proyecta <= 100 %), 'justo' (hasta 110 %) o 'pasado' (mas de 110 %). */
  estado: 'bien' | 'justo' | 'pasado'
}

/**
 * A1: proyecta el gasto a fin de mes con el ritmo que se lleva.
 * Solo tiene sentido para el mes en curso: para meses pasados el "dia" es el
 * ultimo (la proyeccion es lo gastado) y para futuros se devuelve null.
 */
export function calcularRitmo(
  gastado: number,
  presupuesto: number,
  periodo: string,
  hoy: Date = new Date(),
  /** Gasto fijo ya hecho: suma al total pero no se proyecta. */
  fijo = 0,
): Ritmo | null {
  const inicio = parseLocalDate(periodo)
  const dias = diasDelMes(periodo)
  const mesHoy = hoy.getFullYear() * 12 + hoy.getMonth()
  const mesPeriodo = inicio.getFullYear() * 12 + inicio.getMonth()
  if (mesPeriodo > mesHoy) return null
  const dia = mesPeriodo < mesHoy ? dias : hoy.getDate()

  const proyectado = (gastado / dia) * dias + fijo
  const porcentajeProyectado =
    presupuesto > 0 ? (proyectado / presupuesto) * 100 : proyectado > 0 ? Infinity : 0
  const diasRestantes = dias - dia + 1
  const porDiaDisponible = Math.max(presupuesto - gastado - fijo, 0) / diasRestantes
  const estado =
    porcentajeProyectado <= 100 ? 'bien' : porcentajeProyectado <= 110 ? 'justo' : 'pasado'
  return { dia, dias, proyectado, porcentajeProyectado, porDiaDisponible, estado }
}

interface FondoParaRitmo {
  tipo?: string | null
  monto_presupuestado?: number | string | null
  categorias_mensuales?:
    | {
        movimientos?: { monto: number | string | null; servicio_id?: string | null }[] | null
      }[]
    | null
}

/**
 * Ritmo del mes considerando solo los fondos de gasto: el ahorro y la inversion
 * no son "gasto" que convenga frenar. Los servicios fijos se descuentan enteros
 * al armar el mes, asi que suman al total pero no se proyectan: un alquiler
 * cobrado el dia 1 no quiere decir que se vaya a gastar 30 veces.
 */
export function ritmoDeFondosDeGasto(
  fondos: FondoParaRitmo[] | null | undefined,
  periodo: string,
  hoy: Date = new Date(),
): Ritmo | null {
  const deGasto = (fondos ?? []).filter((f) => (f.tipo ?? 'gasto') === 'gasto')
  const presupuesto = deGasto.reduce((s, f) => s + (Number(f.monto_presupuestado) || 0), 0)
  let gastado = 0
  let servicios = 0
  for (const m of deGasto
    .flatMap((f) => f.categorias_mensuales ?? [])
    .flatMap((c) => c.movimientos ?? [])) {
    if (m.servicio_id) servicios += Number(m.monto) || 0
    else gastado += Number(m.monto) || 0
  }
  if (presupuesto <= 0) return null
  // Solo hay servicios y estan todos cubiertos: no hay ritmo que mostrar.
  if (servicios > 0 && gastado === 0 && presupuesto <= servicios) return null
  return calcularRitmo(gastado, presupuesto, periodo, hoy, servicios)
}

/**
 * Sin fondos: cuanto se puede gastar por dia, de hoy a fin de mes, con la plata
 * libre. null si no es el mes en curso. No proyecta el gasto: sin topes, un
 * alquiler pagado el dia 2 haria parecer que el mes termina en rojo.
 */
export function gastoPorDia(
  libre: number,
  periodo: string,
  hoy: Date = new Date(),
): { porDia: number; diasRestantes: number } | null {
  const inicio = parseLocalDate(periodo)
  if (inicio.getFullYear() !== hoy.getFullYear() || inicio.getMonth() !== hoy.getMonth()) {
    return null
  }
  const diasRestantes = diasDelMes(periodo) - hoy.getDate() + 1
  return { porDia: Math.max(libre, 0) / diasRestantes, diasRestantes }
}
