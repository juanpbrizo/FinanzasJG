/** Acepta "1.234,56", "1234,5", "1234.56" o "1234": el teclado argentino usa coma decimal. */
export function leerMonto(texto: string): number {
  const limpio = texto.trim().replace(/\s/g, '')
  if (!limpio) return NaN
  if (limpio.includes(',')) return Number(limpio.replace(/\./g, '').replace(',', '.'))
  // "1.234" o "12.500.000" sin coma: son puntos de miles.
  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) return Number(limpio.replace(/\./g, ''))
  return Number(limpio)
}
