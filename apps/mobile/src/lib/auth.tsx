import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { queryClient } from './queryClient'

interface EstadoAuth {
  session: Session | null
  cargando: boolean
  ingresar: (email: string, password: string) => Promise<void>
  salir: () => Promise<void>
}

const AuthContext = createContext<EstadoAuth | null>(null)

function mensajeError(error: { code?: string; status?: number; message?: string }) {
  if (error.code === 'invalid_credentials' || error.status === 400) {
    return 'Email o contraseña incorrectos.'
  }
  return error.message || 'No se pudo iniciar sesión.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  // Sin Supabase configurado no hay nada que esperar.
  const [cargando, setCargando] = useState(supabase !== null)

  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCargando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => setSession(nueva))
    return () => data.subscription.unsubscribe()
  }, [])

  const valor = useMemo<EstadoAuth>(
    () => ({
      session,
      cargando,
      async ingresar(email, password) {
        if (!supabase) throw new Error('Falta configurar Supabase.')
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw new Error(mensajeError(error))
      },
      async salir() {
        await supabase?.auth.signOut()
        queryClient.clear()
      },
    }),
    [session, cargando],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
