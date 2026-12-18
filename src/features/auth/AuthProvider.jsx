import { useCallback, useEffect, useMemo, useState } from 'react'
import { getSupabase, llegoDesdeRecuperacion, PARAM_RECUPERAR } from '../../lib/supabase'
import { queryClient } from '../../lib/queryClient'
import { AuthContext } from './AuthContext'

const CREDENCIALES_INVALIDAS = 'Credenciales incorrectas o usuario no autorizado.'

/**
 * Traduce los errores de Supabase a mensajes accionables.
 * Un email inexistente y una contrasena incorrecta devuelven el mismo
 * mensaje a proposito: no se filtra que cuentas existen.
 */
function mensajeDeErrorAuth(error) {
  const codigo = error?.code ?? ''
  const detalle = error?.message ?? ''
  if (
    codigo === 'invalid_credentials' ||
    codigo === 'user_not_found' ||
    error?.status === 400 ||
    /invalid login credentials|user not found/i.test(detalle)
  ) {
    return CREDENCIALES_INVALIDAS
  }
  return detalle || 'No se pudo iniciar sesion.'
}

function limpiarParamRecuperar() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(PARAM_RECUPERAR)) return
  url.searchParams.delete(PARAM_RECUPERAR)
  window.history.replaceState(window.history.state, '', url.toString())
}

/**
 * Unica fuente de verdad de la sesion.
 * Ningun otro modulo debe llamar a `supabase.auth` para leer el usuario.
 */
export default function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [recuperando, setRecuperando] = useState(llegoDesdeRecuperacion)

  useEffect(() => {
    const supabase = getSupabase()
    let activo = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!activo) return
        if (error) console.error('[auth] No se pudo recuperar la sesion:', error.message)
        setSession(data?.session ?? null)
      })
      .finally(() => {
        if (activo) setLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((evento, nuevaSesion) => {
      if (evento === 'PASSWORD_RECOVERY') setRecuperando(true)
      setSession(nuevaSesion)
      setLoading(false)
    })

    return () => {
      activo = false
      subscription.unsubscribe()
    }
  }, [])

  const signInWithPassword = useCallback(async (email, password) => {
    const supabase = getSupabase()
    // Aplicacion privada: las cuentas se crean desde el panel de Supabase.
    // No hay registro publico; el unico correo es el de recuperar contraseña.
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(mensajeDeErrorAuth(error))
    // Si habia un link de recuperacion vencido, entrar con la contraseña lo descarta.
    limpiarParamRecuperar()
    setRecuperando(false)
  }, [])

  const signOut = useCallback(async () => {
    const supabase = getSupabase()
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    // Los datos cacheados pertenecen al usuario saliente: se descartan.
    queryClient.clear()
  }, [])

  const enviarRecuperacion = useCallback(async (email) => {
    const supabase = getSupabase()
    // Vuelve a la raiz de la app con ?recuperar=1; la URL tiene que estar
    // habilitada en Supabase > Authentication > URL Configuration.
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}?${PARAM_RECUPERAR}=1`
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
    // Si el email no existe Supabase no da error: no se filtra que cuentas hay.
    if (error) throw new Error(error.message || 'No se pudo enviar el mail.')
  }, [])

  const actualizarPassword = useCallback(async (password) => {
    const supabase = getSupabase()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new Error(error.message || 'No se pudo cambiar la contraseña.')
    setRecuperando(false)
    limpiarParamRecuperar()
  }, [])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signInWithPassword,
      signOut,
      recuperando,
      enviarRecuperacion,
      actualizarPassword,
    }),
    [
      session,
      loading,
      signInWithPassword,
      signOut,
      recuperando,
      enviarRecuperacion,
      actualizarPassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
