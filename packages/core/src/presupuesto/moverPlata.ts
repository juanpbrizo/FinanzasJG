import { formatCurrency } from '../formatters'
import { cuentasDelMes, type ResumenMes } from './cuentasDelMes'
import { estadoFondo, fondosVigentes, type FondoConMovimientos } from './estadoFondo'

/** Valor que se usa como "origen" cuando la plata sale del dinero sin asignar. */
export const SIN_ASIGNAR = 'sin-asignar'

export interface OrigenPlata {
  id: string
  nombre: string
  disponible: number
}

/** Como se llama la plata que no esta en ningun fondo, segun el modo de la cuenta. */
export const nombreSinAsignar = (sinFondos: boolean) =>
  sinFondos ? 'Plata disponible' : 'Sin asignar'

const centavos = (n: number) => Math.round(n * 100) / 100

/**
 * De donde se puede sacar plata: primero lo sin asignar, despues cada fondo.
 * Sin fondos hay un solo lugar: la plata disponible.
 */
export function origenesDePlata(
  resumen: ResumenMes | null | undefined,
  fondos: (FondoConMovimientos & { id: string; nombre: string })[] | null | undefined,
): OrigenPlata[] {
  const { sinAsignar, sinFondos } = cuentasDelMes(resumen)
  return [
    { id: SIN_ASIGNAR, nombre: nombreSinAsignar(sinFondos), disponible: sinAsignar },
    ...(sinFondos ? [] : fondosVigentes(fondos)).map((f) => ({
      id: f.id,
      nombre: f.nombre,
      disponible: centavos(estadoFondo(f).disponible),
    })),
  ].map((o) => ({ ...o, disponible: Math.max(0, o.disponible) }))
}

/** Lo que le falta a un fondo para dejar de estar pasado (0 si no se paso). */
export function faltanteDelFondo(fondo: FondoConMovimientos | null | undefined): number {
  return centavos(Math.max(0, -estadoFondo(fondo).disponible))
}

/** Devuelve el mensaje de error, o null si el movimiento se puede hacer. */
export function errorAlMover(
  origenes: OrigenPlata[],
  mov: { origenId: string; destinoId: string; monto: number },
): string | null {
  const origen = origenes.find((o) => o.id === mov.origenId)
  if (!origen) return 'Elegí de dónde sale la plata.'
  if (!mov.destinoId) return 'Elegí a qué fondo va la plata.'
  if (mov.origenId === mov.destinoId) return 'El origen y el destino tienen que ser distintos.'
  if (!Number.isFinite(mov.monto) || mov.monto <= 0) return 'El monto debe ser mayor a 0.'
  if (mov.monto > origen.disponible)
    return `No alcanza: en ${origen.nombre} hay ${formatCurrency(origen.disponible)}.`
  return null
}
