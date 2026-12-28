import 'react-native-url-polyfill/auto'
import { AppState, Platform } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import { configurarSupabase, type ClienteFinanzas } from '@finanzasjg/core/supabase'
import type { Database } from '@finanzasjg/core/database.types'
import { almacen } from './almacen'

// Se limpian espacios, saltos de linea de Windows (\r) y comillas que a veces
// quedan al copiar el .env: con cualquiera de ellos Supabase rechaza el pedido.
const limpiar = (valor: string | undefined) =>
  valor?.trim().replace(/^["']|["']$/g, '') || undefined

export const url = limpiar(process.env.EXPO_PUBLIC_SUPABASE_URL)
export const anonKey = limpiar(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY)

export const faltanVariables = [
  ['EXPO_PUBLIC_SUPABASE_URL', url],
  ['EXPO_PUBLIC_SUPABASE_ANON_KEY', anonKey],
]
  .filter(([, valor]) => !valor)
  .map(([nombre]) => nombre as string)

/**
 * Cliente de Supabase para el telefono. La sesion se guarda cifrada (ver almacen.ts).
 * Solo la anon key: la service_role nunca va en la app.
 */
export const supabase: ClienteFinanzas | null =
  faltanVariables.length === 0
    ? createClient<Database>(url as string, anonKey as string, {
        auth: {
          storage: Platform.OS === 'web' ? undefined : almacen,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null

configurarSupabase(supabase)

// Refresca el token solo con la app en primer plano (recomendado por Supabase en RN).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}
