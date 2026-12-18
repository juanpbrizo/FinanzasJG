/** F5: reglas de categoria por descripcion. Logica pura. */

export interface Regla {
  id: string
  patron: string
  categoria_plantilla_id: string
}

/** Minusculas, sin acentos y sin espacios repetidos. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Regla que corresponde a una descripcion: la que contiene el patron mas largo
 * (asi "uber eats" le gana a "uber").
 */
export function buscarRegla<R extends Regla>(descripcion: string, reglas: R[]): R | null {
  const texto = normalizar(descripcion)
  if (texto.length < 2) return null
  let mejor: R | null = null
  for (const r of reglas) {
    const patron = normalizar(r.patron)
    if (patron.length >= 2 && texto.includes(patron)) {
      if (!mejor || patron.length > normalizar(mejor.patron).length) mejor = r
    }
  }
  return mejor
}

interface FondoMes {
  id: string
  categorias_mensuales?: { id: string; plantilla_id?: string | null }[] | null
}

/** Fondo y categoria del mes que corresponden a la categoria de plantilla de la regla. */
export function categoriaDelMes(
  fondos: FondoMes[] | null | undefined,
  categoriaPlantillaId: string,
): { fondo_id: string; categoria_mensual_id: string } | null {
  for (const f of fondos ?? []) {
    const cat = (f.categorias_mensuales ?? []).find((c) => c.plantilla_id === categoriaPlantillaId)
    if (cat) return { fondo_id: f.id, categoria_mensual_id: cat.id }
  }
  return null
}

/** Patron propuesto para "recordar" una descripcion: las dos primeras palabras. */
export function patronSugerido(descripcion: string): string {
  return normalizar(descripcion).split(' ').slice(0, 2).join(' ')
}
