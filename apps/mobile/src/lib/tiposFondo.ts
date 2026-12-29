/** Ahorro solo queda para los fondos viejos: ahora se ahorra en frascos. */
export const TIPOS_FONDO = [
  { valor: 'gasto', etiqueta: 'Gasto' },
  { valor: 'ahorro', etiqueta: 'Ahorro' },
  { valor: 'inversion', etiqueta: 'Inversión' },
  { valor: 'deuda', etiqueta: 'Deuda' },
] as const

export type TipoFondo = (typeof TIPOS_FONDO)[number]['valor']
