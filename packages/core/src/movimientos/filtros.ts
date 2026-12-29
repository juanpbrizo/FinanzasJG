export interface FiltrosMovimientos {
  texto: string
  fondo: string
  categoria: string
  medioPago: string
  desde: string
  hasta: string
  montoMin: string
  montoMax: string
}

export interface FiltrosNormalizados {
  texto?: string
  fondo?: string
  categoria?: string
  medioPago?: string
  desde?: string
  hasta?: string
  montoMin?: number
  montoMax?: number
}

export const FILTROS_VACIOS: FiltrosMovimientos = {
  texto: '',
  fondo: '',
  categoria: '',
  medioPago: '',
  desde: '',
  hasta: '',
  montoMin: '',
  montoMax: '',
}

/** Escapa los comodines de LIKE para que "50%" se busque literal. */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c: string) => `\\${c}`)
}

/**
 * Normaliza los filtros del formulario: recorta textos, descarta vacios y
 * montos invalidos. Devuelve solo lo que hay que mandar a la base.
 */
export function normalizarFiltros(filtros: Partial<FiltrosMovimientos> = {}): FiltrosNormalizados {
  const f: FiltrosMovimientos = { ...FILTROS_VACIOS, ...filtros }
  const salida: FiltrosNormalizados = {}
  const texto = f.texto.trim()
  if (texto) salida.texto = texto
  if (f.fondo) salida.fondo = f.fondo
  if (f.categoria) salida.categoria = f.categoria
  if (f.medioPago) salida.medioPago = f.medioPago
  if (f.desde) salida.desde = f.desde
  if (f.hasta) salida.hasta = f.hasta
  const min = Number(f.montoMin)
  const max = Number(f.montoMax)
  if (f.montoMin !== '' && Number.isFinite(min)) salida.montoMin = min
  if (f.montoMax !== '' && Number.isFinite(max)) salida.montoMax = max
  return salida
}

export function hayFiltros(filtros: Partial<FiltrosMovimientos>): boolean {
  return Object.keys(normalizarFiltros(filtros)).length > 0
}
