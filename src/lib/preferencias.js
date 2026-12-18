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

export { resolverUltimoGasto } from '@finanzasjg/core/ultimoGasto'

export function guardarUltimoGasto({ fondoNombre, categoriaNombre, medioPago, cuentaId }) {
  escribir(CLAVE_ULTIMO_GASTO, { fondoNombre, categoriaNombre, medioPago, cuentaId })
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
