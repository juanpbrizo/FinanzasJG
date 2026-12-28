import { mensajeError } from './erroresAuth'

/** Ruta a la que vuelve el navegador: finanzasjg://ingreso-google */
export const RUTA_REGRESO = 'ingreso-google'

/**
 * Saca el codigo de la direccion con la que vuelve el navegador, o null si la
 * persona cancelo en la pantalla de Google. Lanza si Supabase rechazo el ingreso.
 */
export function codigoDeRegreso(direccion: string): string | null {
  const { searchParams, hash } = new URL(direccion)
  const enHash = new URLSearchParams(hash.slice(1))
  const dato = (nombre: string) => searchParams.get(nombre) ?? enHash.get(nombre)

  const codigo = dato('code')
  if (codigo) return codigo

  // access_denied solo es cancelar; con error_code es un rechazo de Supabase.
  const motivo = dato('error_code')
  if (!motivo && dato('error') === 'access_denied') return null
  throw new Error(
    mensajeError({ code: motivo ?? undefined }, 'No se pudo entrar con Google. Probá de nuevo.'),
  )
}

/** Quien entra solo con Google no tiene contraseña para confirmar. */
export function tieneClave(usuario: { app_metadata?: { providers?: unknown } }) {
  const formas = usuario.app_metadata?.providers
  return !Array.isArray(formas) || formas.includes('email')
}
