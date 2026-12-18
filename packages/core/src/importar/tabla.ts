/**
 * F6: leer extractos del banco o resumenes de tarjeta (CSV o Excel ya leido
 * como tabla) y convertirlos en gastos e ingresos. Logica pura.
 */
import { normalizar } from '../reglas/aplicar'

export type Celda = string | number | boolean | Date | null | undefined
export type Tabla = Celda[][]

/** Separa un CSV en filas y celdas; detecta ; , o tabulador y respeta comillas. */
export function leerCsv(texto: string): string[][] {
  const limpio = texto.replace(/^\uFEFF/, '')
  const primera = limpio.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const sinComillas = primera.replace(/"[^"]*"/g, '')
  const candidatos = [';', ',', '\t'] as const
  const separador = candidatos.reduce((a, b) =>
    sinComillas.split(b).length > sinComillas.split(a).length ? b : a,
  )

  const filas: string[][] = []
  let fila: string[] = []
  let celda = ''
  let entreComillas = false
  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i]
    if (entreComillas) {
      if (ch === '"' && limpio[i + 1] === '"') {
        celda += '"'
        i++
      } else if (ch === '"') entreComillas = false
      else celda += ch
    } else if (ch === '"') entreComillas = true
    else if (ch === separador) {
      fila.push(celda)
      celda = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && limpio[i + 1] === '\n') i++
      fila.push(celda)
      if (fila.some((c) => c.trim())) filas.push(fila)
      fila = []
      celda = ''
    } else celda += ch
  }
  fila.push(celda)
  if (fila.some((c) => c.trim())) filas.push(fila)
  return filas.map((f) => f.map((c) => c.trim()))
}

/** "1.234,56", "-1234.56", "$ 1.234", "(500,00)" o un numero de Excel. */
export function leerNumero(valor: Celda): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null
  if (typeof valor !== 'string') return null
  let t = valor.replace(/\s/g, '').replace(/[$]|US[D$]?|ARS/gi, '')
  if (!t) return null
  let negativo = false
  if (/^\(.*\)$/.test(t)) {
    negativo = true
    t = t.slice(1, -1)
  }
  if (t.endsWith('-')) {
    negativo = true
    t = t.slice(0, -1)
  }
  if (t.startsWith('-')) {
    negativo = !negativo
    t = t.slice(1)
  } else if (t.startsWith('+')) t = t.slice(1)
  if (!/^[\d.,]+$/.test(t)) return null
  const ultimaComa = t.lastIndexOf(',')
  const ultimoPunto = t.lastIndexOf('.')
  if (ultimaComa > ultimoPunto) {
    // Formato argentino: 1.234,56
    t = t.replace(/\./g, '').replace(',', '.')
  } else if (ultimoPunto > ultimaComa && ultimaComa !== -1) {
    // 1,234.56
    t = t.replace(/,/g, '')
  } else if (ultimaComa === -1 && /^\d{1,3}(\.\d{3})+$/.test(t)) {
    // 1.234 sin decimales: puntos de miles.
    t = t.replace(/\./g, '')
  }
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return negativo ? -n : n
}

const dos = (n: number) => String(n).padStart(2, '0')

/** Fecha como "YYYY-MM-DD": acepta dd/mm/aaaa, dd/mm/aa, aaaa-mm-dd y fechas de Excel. */
export function leerFecha(valor: Celda): string | null {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return null
    // Excel guarda fechas sin hora: se usa la fecha UTC para no correrla un dia.
    return `${valor.getUTCFullYear()}-${dos(valor.getUTCMonth() + 1)}-${dos(valor.getUTCDate())}`
  }
  if (typeof valor !== 'string') return null
  const t = valor.trim()
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  let anio: number, mes: number, dia: number
  if (m) {
    ;[anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  } else {
    m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
    if (!m) return null
    ;[dia, mes, anio] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (anio < 100) anio += 2000
  }
  const fecha = new Date(anio, mes - 1, dia)
  if (fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null
  return `${anio}-${dos(mes)}-${dos(dia)}`
}

export interface Columnas {
  filaEncabezado: number
  fecha: number
  descripcion: number
  /** Una sola columna de importe con signo. */
  monto: number | null
  /** O dos columnas: debito (sale) y credito (entra). */
  debito: number | null
  credito: number | null
}

const texto = (c: Celda) => normalizar(c instanceof Date ? '' : String(c ?? ''))

/** Busca el encabezado en las primeras filas y adivina que columna es cada cosa. */
export function detectarColumnas(tabla: Tabla): Columnas | null {
  for (let f = 0; f < Math.min(tabla.length, 15); f++) {
    const celdas = tabla[f].map(texto)
    const buscar = (re: RegExp, excluir: number[] = []) =>
      celdas.findIndex((c, i) => !excluir.includes(i) && re.test(c))
    const fecha = buscar(/^fecha|fecha$|^date/)
    if (fecha === -1) continue
    const descripcion = buscar(
      /descrip|concepto|detalle|referencia|movimiento|comercio|establecimiento/,
      [fecha],
    )
    const debito = buscar(/debito|debe|egreso|salida|cargo/, [fecha, descripcion])
    const credito = buscar(/credito|haber|ingreso|entrada|abono/, [fecha, descripcion, debito])
    const monto = buscar(/importe|monto|valor|pesos|\$|total/, [
      fecha,
      descripcion,
      debito,
      credito,
    ])
    if (descripcion === -1) continue
    if (monto !== -1) {
      return { filaEncabezado: f, fecha, descripcion, monto, debito: null, credito: null }
    }
    if (debito !== -1 || credito !== -1) {
      return {
        filaEncabezado: f,
        fecha,
        descripcion,
        monto: null,
        debito: debito === -1 ? null : debito,
        credito: credito === -1 ? null : credito,
      }
    }
  }
  return null
}

export interface FilaImportada {
  /** Indice de la fila en la tabla, para identificarla. */
  fila: number
  fecha: string
  descripcion: string
  monto: number
  tipo: 'gasto' | 'ingreso'
}

/**
 * Convierte la tabla en gastos e ingresos. Con una sola columna de importe,
 * `gastosNegativos` dice si los gastos vienen con signo menos (extracto del
 * banco) o positivos (resumen de tarjeta).
 */
export function armarFilas(
  tabla: Tabla,
  columnas: Columnas,
  gastosNegativos: boolean,
): { filas: FilaImportada[]; descartadas: number } {
  const filas: FilaImportada[] = []
  let descartadas = 0
  for (let i = columnas.filaEncabezado + 1; i < tabla.length; i++) {
    const r = tabla[i]
    const fecha = leerFecha(r[columnas.fecha])
    const descripcion = String(r[columnas.descripcion] ?? '')
      .replace(/\s+/g, ' ')
      .trim()
    let importe: number | null = null
    if (columnas.monto !== null) {
      const n = leerNumero(r[columnas.monto])
      if (n !== null) importe = gastosNegativos ? -n : n
    } else {
      const deb = columnas.debito !== null ? leerNumero(r[columnas.debito]) : null
      const cre = columnas.credito !== null ? leerNumero(r[columnas.credito]) : null
      if (deb) importe = Math.abs(deb)
      else if (cre) importe = -Math.abs(cre)
    }
    if (!fecha || !descripcion || !importe) {
      descartadas++
      continue
    }
    filas.push({
      fila: i,
      fecha,
      descripcion,
      monto: Math.round(Math.abs(importe) * 100) / 100,
      tipo: importe > 0 ? 'gasto' : 'ingreso',
    })
  }
  return { filas, descartadas }
}

/** Clave para detectar un movimiento ya cargado: fecha, monto y descripcion. */
export function claveMovimiento(m: { fecha: string; monto: number; descripcion: string }) {
  return `${m.fecha}|${Number(m.monto).toFixed(2)}|${normalizar(m.descripcion)}`
}
