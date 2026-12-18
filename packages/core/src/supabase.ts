import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

export type ClienteFinanzas = SupabaseClient<Database>

let cliente: ClienteFinanzas | null = null

/**
 * Cada app crea su propio cliente (la web con las variables de Vite, la app
 * nativa con las de Expo y su almacenamiento) y lo registra aca al arrancar.
 * Todo el codigo compartido lo obtiene con getSupabase().
 */
export function configurarSupabase(nuevo: ClienteFinanzas | null) {
  cliente = nuevo
}

export function getSupabase(): ClienteFinanzas {
  if (!cliente) {
    throw new Error('Supabase no está configurado: falta llamar a configurarSupabase().')
  }
  return cliente
}
