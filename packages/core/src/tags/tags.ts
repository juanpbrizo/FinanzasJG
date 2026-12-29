import { normalizar } from '../reglas/aplicar'

/**
 * Los tags son las categorias vistas sin su fondo. Logica pura.
 * Cada gasto tiene uno solo, asi los graficos suman 100 %.
 */

/** Los gastos de estos fondos son retiros de ahorro: no se ofrecen como tag. */
const SIN_TAGS = ['ahorro', 'inversion']

export interface Tag {
  /** Id de la categoria: la del mes al cargar gastos, la de la plantilla en el resto. */
  id: string
  /** Nombre para mostrar; si dos fondos tienen la misma categoria, aclara el fondo. */
  etiqueta: string
  nombre: string
  fondoId: string
}

interface CategoriaDelMes {
  id: string
  nombre: string
  plantilla_id?: string | null
  movimientos?: unknown[] | null
}

interface FondoBase {
  id: string
  nombre: string
  tipo?: string | null
  /** El fondo automatico de los servicios fijos: sus gastos no se cargan a mano. */
  de_servicios?: boolean | null
}

const ofreceTags = (fondo: FondoBase) =>
  !SIN_TAGS.includes(fondo.tipo ?? 'gasto') && !fondo.de_servicios

function armarTags(filas: { categoria: { id: string; nombre: string }; fondo: FondoBase }[]) {
  const veces = new Map<string, number>()
  for (const { categoria } of filas) {
    const clave = normalizar(categoria.nombre)
    veces.set(clave, (veces.get(clave) ?? 0) + 1)
  }
  return filas
    .map(({ categoria, fondo }): Tag => ({
      id: categoria.id,
      nombre: categoria.nombre,
      fondoId: fondo.id,
      etiqueta:
        (veces.get(normalizar(categoria.nombre)) ?? 0) > 1
          ? `${categoria.nombre} (${fondo.nombre})`
          : categoria.nombre,
    }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'))
}

/**
 * Tags para elegir en un gasto del mes. Un tag borrado de la plantilla solo
 * sigue si ya tiene gastos. `conservarId` deja siempre el del gasto que se edita.
 */
export function tagsDelMes(
  fondos: (FondoBase & { categorias_mensuales?: CategoriaDelMes[] | null })[] | null | undefined,
  conservarId?: string | null,
): Tag[] {
  return armarTags(
    (fondos ?? []).flatMap((fondo) =>
      (fondo.categorias_mensuales ?? [])
        .filter(
          (c) =>
            c.id === conservarId ||
            (ofreceTags(fondo) && (!!c.plantilla_id || !!c.movimientos?.length)),
        )
        .map((categoria) => ({ categoria, fondo })),
    ),
  )
}

/** Tags de la plantilla, para lo que se repite (suscripciones, cuotas, reglas). */
export function tagsDePlantilla(
  fondos:
    | (FondoBase & {
        categorias_plantilla?: { id: string; nombre: string; activo?: boolean | null }[] | null
      })[]
    | null
    | undefined,
  conservarId?: string | null,
): Tag[] {
  return armarTags(
    (fondos ?? []).flatMap((fondo) =>
      (fondo.categorias_plantilla ?? [])
        .filter((c) => c.id === conservarId || (c.activo !== false && ofreceTags(fondo)))
        .map((categoria) => ({ categoria, fondo })),
    ),
  )
}

export interface GastoPorTag {
  /** Nombre normalizado: junta la misma categoria de dos fondos. */
  clave: string
  nombre: string
  total: number
  /** Parte del gasto total del mes, de 0 a 100. */
  porcentaje: number
  cantidad: number
}

/** Lo gastado en el mes por tag, de mayor a menor. Suma todo lo gastado. */
export function gastoPorTag(
  fondos:
    | {
        categorias_mensuales?:
          { nombre: string; movimientos?: { monto: number | string | null }[] | null }[] | null
      }[]
    | null
    | undefined,
): GastoPorTag[] {
  const porTag = new Map<string, GastoPorTag>()
  let total = 0
  for (const c of (fondos ?? []).flatMap((f) => f.categorias_mensuales ?? [])) {
    for (const m of c.movimientos ?? []) {
      const monto = Number(m.monto) || 0
      const clave = normalizar(c.nombre)
      const fila = porTag.get(clave) ?? {
        clave,
        nombre: c.nombre,
        total: 0,
        porcentaje: 0,
        cantidad: 0,
      }
      fila.total += monto
      fila.cantidad += 1
      total += monto
      porTag.set(clave, fila)
    }
  }
  return [...porTag.values()]
    .map((t) => ({ ...t, porcentaje: total > 0 ? (t.total / total) * 100 : 0 }))
    .sort((a, b) => b.total - a.total)
}

/** Los gastos del mes en una sola lista, del mas nuevo al mas viejo; `clave` filtra un tag. */
export function gastosDelMes<M extends { fecha_transaccion: string }>(
  fondos:
    | {
        id: string
        nombre: string
        categorias_mensuales?: { id: string; nombre: string; movimientos?: M[] | null }[] | null
      }[]
    | null
    | undefined,
  clave?: string | null,
) {
  return (fondos ?? [])
    .flatMap((fondo) =>
      (fondo.categorias_mensuales ?? [])
        .filter((c) => !clave || normalizar(c.nombre) === clave)
        .flatMap((c) =>
          (c.movimientos ?? []).map((m) => ({
            ...m,
            fondo_id: fondo.id,
            fondo_nombre: fondo.nombre,
            categoria_mensual_id: c.id,
            categoria_nombre: c.nombre,
          })),
        ),
    )
    .sort((a, b) => b.fecha_transaccion.localeCompare(a.fecha_transaccion))
}
