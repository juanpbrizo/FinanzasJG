import * as Crypto from 'expo-crypto'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { mensajeError } from './erroresAuth'
import { codigoDeRegreso, RUTA_REGRESO } from './regresoGoogle'
import { anonKey, url } from './supabase'

const pedir = (ruta: string, opciones?: RequestInit) =>
  fetch(`${url}/auth/v1/${ruta}`, {
    ...opciones,
    headers: { apikey: anonKey ?? '', 'Content-Type': 'application/json' },
  })

/** true si el ingreso con Google esta activado en Supabase. */
export async function googleActivado(): Promise<boolean> {
  const respuesta = await pedir('settings')
  if (!respuesta.ok) throw new Error('No se pudo consultar Supabase.')
  const { external } = (await respuesta.json()) as { external?: { google?: boolean } }
  return external?.google === true
}

const paraUrl = (base64: string) =>
  base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/**
 * Abre Google en el navegador del telefono y devuelve los tokens de la sesion,
 * o null si la persona cancelo.
 *
 * Usa PKCE: al volver llega un codigo que solo sirve junto con el verificador,
 * que nunca sale de la app. Se arma a mano porque supabase-js en React Native
 * genera el verificador con Math.random, que se puede adivinar.
 */
export async function pedirSesionGoogle() {
  const verificador = Array.from(Crypto.getRandomBytes(32), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const desafio = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verificador, {
    encoding: Crypto.CryptoEncoding.BASE64,
  })
  const regreso = Linking.createURL(RUTA_REGRESO)
  const consulta = new URLSearchParams({
    provider: 'google',
    redirect_to: regreso,
    code_challenge: paraUrl(desafio),
    code_challenge_method: 's256',
    // Deja elegir la cuenta aunque ya se haya entrado con otra.
    prompt: 'select_account',
  })
  const resultado = await WebBrowser.openAuthSessionAsync(
    `${url}/auth/v1/authorize?${consulta}`,
    regreso,
  )
  if (resultado.type !== 'success') return null
  const codigo = codigoDeRegreso(resultado.url)
  if (!codigo) return null

  const respuesta = await pedir('token?grant_type=pkce', {
    method: 'POST',
    body: JSON.stringify({ auth_code: codigo, code_verifier: verificador }),
  }).catch((causa: Error) => {
    throw new Error(mensajeError(causa), { cause: causa })
  })
  if (!respuesta.ok) throw new Error('No se pudo entrar con Google. Probá de nuevo.')
  return (await respuesta.json()) as { access_token: string; refresh_token: string }
}
