import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * Lista de variables ausentes o vacias. Si tiene elementos, la app NO arranca:
 * `main.jsx` renderiza <EnvErrorScreen /> en lugar del arbol normal.
 *
 * Regla de seguridad (Fase 0.5): aqui solo se usa la ANON KEY.
 * La `service_role` jamas debe llegar al bundle del navegador.
 */
export const missingEnvVars = [
  ['VITE_SUPABASE_URL', supabaseUrl],
  ['VITE_SUPABASE_ANON_KEY', supabaseAnonKey],
]
  .filter(([, value]) => !value)
  .map(([name]) => name)

export const isSupabaseConfigured = missingEnvVars.length === 0

if (!isSupabaseConfigured) {
  console.error(
    `[app-finanzas] Faltan variables de entorno obligatorias: ${missingEnvVars.join(', ')}.\n` +
      'Crea un archivo .env.local en la raiz del proyecto con esas claves y reinicia el servidor de Vite.',
  )
}

/** Parametro que agrega el link del mail de recuperacion de contraseña. */
export const PARAM_RECUPERAR = 'recuperar'

/**
 * Se lee ANTES de crear el cliente: al llegar desde el mail, Supabase canjea
 * el `code` de la URL y lo borra apenas arranca.
 */
export const llegoDesdeRecuperacion =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has(PARAM_RECUPERAR)

/**
 * Cliente unico de Supabase. Es `null` cuando la configuracion es invalida,
 * de modo que un error de configuracion falle de forma ruidosa y temprana
 * en vez de simularse con datos vacios.
 * @type {import('@supabase/supabase-js').SupabaseClient | null}
 */
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // PKCE deja el codigo en ?code=... (no en el #), que es lo que
        // necesita el HashRouter para no confundirlo con una ruta.
        flowType: 'pkce',
      },
    })
  : null

/** Acceso seguro al cliente para capas de datos que no toleran `null`. */
export function getSupabase() {
  if (!supabase) {
    throw new Error(
      `Supabase no esta configurado. Variables faltantes: ${missingEnvVars.join(', ')}`,
    )
  }
  return supabase
}
