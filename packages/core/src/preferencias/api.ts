import { getSupabase } from '../supabase'

/** Preferencias de la cuenta: valen igual en la web y en el telefono. */
export interface PreferenciasCuenta {
  usaFondos: boolean
}

/** Sin nada guardado, la cuenta usa fondos (como siempre). */
export async function obtenerPreferenciasCuenta(): Promise<PreferenciasCuenta> {
  const { data, error } = await getSupabase()
    .from('preferencias_usuario')
    .select('usa_fondos')
    .maybeSingle()
  if (error) throw error
  return { usaFondos: data?.usa_fondos ?? true }
}

export async function guardarUsaFondos(usaFondos: boolean) {
  const supabase = getSupabase()
  const {
    data: { user },
    error: errorUsuario,
  } = await supabase.auth.getUser()
  if (errorUsuario) throw errorUsuario
  if (!user) throw new Error('Sesión expirada. Volvé a iniciar sesión.')
  const { error } = await supabase.from('preferencias_usuario').upsert({
    usuario_id: user.id,
    usa_fondos: usaFondos,
    actualizado_at: new Date().toISOString(),
  })
  if (error) throw error
}
