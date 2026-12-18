/**
 * Preferencias del dispositivo guardadas en localStorage.
 * Nada de esto es dato financiero: si se pierde, la app sigue funcionando.
 */

const CLAVE_ULTIMO_GASTO = 'finanzasjg:ultimo-gasto'
const CLAVE_TEMA = 'finanzasjg:tema'

export const TEMAS = ['sistema', 'claro', 'oscuro']

function leer(clave) {
  try {
    const valor = window.localStorage.getItem(clave)
    return valor ? JSON.parse(valor) : null
  } catch {
    return null
  }
}

function escribir(clave, valor) {
  try {
    window.localStorage.setItem(clave, JSON.stringify(valor))
  } catch {
    // Modo privado o almacenamiento lleno: no es grave.
  }
}

/**
 * Se guardan los NOMBRES del fondo y la categoria, no sus ids: cada mes tiene
 * sus propias filas, asi que el id de agosto no sirve en septiembre.
 */
export function leerUltimoGasto() {
  return leer(CLAVE_ULTIMO_GASTO)
}

export function guardarUltimoGasto({ fondoNombre, categoriaNombre, medioPago }) {
  escribir(CLAVE_ULTIMO_GASTO, { fondoNombre, categoriaNombre, medioPago })
}

/**
 * Busca en los fondos del mes el fondo y la categoria usados la ultima vez.
 * Devuelve ids vacios si ya no existen.
 */
export function resolverUltimoGasto(fondos, ultimo) {
  const vacio = {
    fondo_id: '',
    categoria_mensual_id: '',
    medio_pago: ultimo?.medioPago || 'efectivo',
  }
  if (!ultimo || !fondos?.length) return vacio
  const fondo = fondos.find((f) => f.nombre === ultimo.fondoNombre)
  if (!fondo) return vacio
  const categoria = (fondo.categorias_mensuales ?? []).find(
    (c) => c.nombre === ultimo.categoriaNombre,
  )
  return {
    fondo_id: fondo.id,
    categoria_mensual_id: categoria?.id ?? '',
    medio_pago: vacio.medio_pago,
  }
}

export function leerTema() {
  const tema = leer(CLAVE_TEMA)
  return TEMAS.includes(tema) ? tema : 'sistema'
}

export function guardarTema(tema) {
  escribir(CLAVE_TEMA, tema)
}

/** Aplica el tema al <html>. "sistema" sigue la preferencia del telefono o la PC. */
export function aplicarTema(tema = leerTema()) {
  const oscuro =
    tema === 'oscuro' ||
    (tema === 'sistema' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', Boolean(oscuro))
}
