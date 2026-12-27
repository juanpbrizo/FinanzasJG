/** Acepta "1.234,56", "1234,5", "1234.56" o "1234": el teclado argentino usa coma decimal. */
export function leerMonto(texto: string): number {
  const limpio = texto.trim().replace(/\s/g, '')
  if (!limpio) return NaN
  if (limpio.includes(',')) return Number(limpio.replace(/\./g, '').replace(',', '.'))
  // "1.234" o "12.500.000" sin coma: son puntos de miles.
  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) return Number(limpio.replace(/\./g, ''))
  return Number(limpio)
}

const agruparMiles = (entero: string) => entero.replace(/\B(?=(\d{3})+$)/g, '.')
const contarDigitos = (texto: string) => texto.replace(/\D/g, '').length

/** Muestra un monto guardado (numero) en el formato que se escribe: "1.234,5". */
export function montoParaEditar(monto: number | string | null | undefined): string {
  const n = Number(monto)
  if (!Number.isFinite(n) || n === 0) return ''
  const [entero, decimales] = String(Math.abs(n)).split('.')
  return `${n < 0 ? '-' : ''}${agruparMiles(entero)}${decimales ? `,${decimales}` : ''}`
}

/**
 * Da formato a un monto mientras se escribe: "100000" -> "100.000".
 * `anterior` es lo que mostraba el campo. Hace falta para distinguir un punto
 * recien tecleado (algunos teclados no tienen coma: vale como coma decimal) de
 * los puntos de miles que puso esta misma funcion.
 */
export function formatearMontoEscrito(texto: string, anterior = ''): string {
  const signo = texto.trim().startsWith('-') ? '-' : ''
  let t = texto.replace(/[^\d.,]/g, '')
  const previo = anterior.replace(/[^\d.,]/g, '')

  if (contarDigitos(t) - contarDigitos(previo) > 1) {
    // Pegado de una vez: "1234.56" y "1,234.56" traen punto decimal.
    const conPuntoDecimal = /^(\d+|\d{1,3}(,\d{3})+)\.\d{1,2}$/
    if (conPuntoDecimal.test(t)) t = t.replace(/,/g, '').replace('.', ',')
  } else if (!t.includes(',')) {
    const punto = puntoTecleado(t, previo)
    if (punto >= 0) t = `${t.slice(0, punto)},${t.slice(punto + 1)}`
  }

  const coma = t.indexOf(',')
  const entero = (coma < 0 ? t : t.slice(0, coma)).replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (coma < 0) return signo + agruparMiles(entero)
  const decimales = t
    .slice(coma + 1)
    .replace(/\D/g, '')
    .slice(0, 2)
  return `${signo}${agruparMiles(entero || '0')},${decimales}`
}

/** Posicion del punto que se acaba de teclear, o -1 si no se tecleo ninguno. */
function puntoTecleado(texto: string, previo: string): number {
  // Al final nunca hay un punto de miles, salvo que se hayan borrado digitos.
  if (texto.endsWith('.') && contarDigitos(texto) >= contarDigitos(previo)) return texto.length - 1
  if (texto.length !== previo.length + 1) return -1
  let i = 0
  while (i < previo.length && texto[i] === previo[i]) i++
  return texto[i] === '.' && texto.slice(i + 1) === previo.slice(i) ? i : -1
}
