import { RUTA_REGRESO } from '../lib/regresoGoogle'

/**
 * Al volver de Google, Android avisa tambien al navegador de pantallas. Esa
 * direccion no es una pantalla: la usa lib/google.ts y aca se ignora.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.includes(RUTA_REGRESO)) return path
  return initial ? '/login' : null
}
