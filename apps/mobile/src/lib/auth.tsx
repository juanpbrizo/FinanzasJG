import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { almacen, CLAVE_ULTIMO_GASTO } from './almacen'
import { eliminarMiCuenta } from '@finanzasjg/core/cuenta/api'
import { CLAVE_PENDIENTES } from './cola'
import { mensajeError } from './erroresAuth'
import { pedirSesionGoogle } from './google'
import { persister, queryClient } from './queryClient'

interface EstadoAuth {
  session: Session | null
  cargando: boolean
  ingresar: (email: string, password: string) => Promise<void>
  /** Crea la cuenta si no existe. Si la persona cancela no pasa nada. */
  ingresarConGoogle: () => Promise<void>
  /** true si falta confirmar el email con el código que se mandó. */
  crearCuenta: (email: string, password: string) => Promise<boolean>
  confirmarEmail: (email: string, codigo: string) => Promise<void>
  reenviarCodigo: (email: string) => Promise<void>
  pedirCodigoClave: (email: string) => Promise<void>
  cambiarClave: (email: string, codigo: string, password: string) => Promise<void>
  /**
   * Revisa la contraseña (null si la cuenta no tiene, porque entra con Google), borra la cuenta y
   * todo lo guardado en el teléfono.
   */
  borrarCuenta: (password: string | null) => Promise<void>
  salir: () => Promise<void>
}

const AuthContext = createContext<EstadoAuth | null>(null)

/** Error de ingreso que la pantalla resuelve pidiendo el código. */
export class EmailSinConfirmar extends Error {}

function cliente() {
  if (!supabase) throw new Error('Falta configurar Supabase.')
  return supabase
}

/** Nada del usuario queda en el telefono: datos guardados y gastos cargados. */
async function limpiarTelefono() {
  queryClient.clear()
  await persister.removeClient()
  await almacen.removeItem(CLAVE_PENDIENTES)
  await almacen.removeItem(CLAVE_ULTIMO_GASTO)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  // Sin Supabase configurado no hay nada que esperar.
  const [cargando, setCargando] = useState(supabase !== null)
  // El código de recuperación ya abre la sesión: mientras falte la contraseña
  // nueva no se muestra la app, para no perder el aviso si el cambio falla.
  const [cambiandoClave, setCambiandoClave] = useState(false)
  const codigoUsado = useRef<string | null>(null)

  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      // Si no se puede leer la sesion guardada, se pide ingresar de nuevo.
      .catch(() => undefined)
      .finally(() => setCargando(false))
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => setSession(nueva))
    return () => data.subscription.unsubscribe()
  }, [])

  const valor = useMemo<EstadoAuth>(
    () => ({
      session: cambiandoClave ? null : session,
      cargando,
      async ingresar(email, password) {
        const { error } = await cliente().auth.signInWithPassword({ email, password })
        if (error?.code === 'email_not_confirmed') throw new EmailSinConfirmar(mensajeError(error))
        if (error) throw new Error(mensajeError(error))
        setCambiandoClave(false)
      },
      async ingresarConGoogle() {
        const tokens = await pedirSesionGoogle()
        if (!tokens) return
        const { error } = await cliente().auth.setSession(tokens)
        if (error) throw new Error(mensajeError(error))
        setCambiandoClave(false)
      },
      async crearCuenta(email, password) {
        const { data, error } = await cliente().auth.signUp({ email, password })
        if (error) throw new Error(mensajeError(error))
        setCambiandoClave(false)
        return !data.session
      },
      async confirmarEmail(email, codigo) {
        const { error } = await cliente().auth.verifyOtp({ email, token: codigo, type: 'email' })
        if (error) throw new Error(mensajeError(error))
        setCambiandoClave(false)
      },
      async reenviarCodigo(email) {
        const { error } = await cliente().auth.resend({ email, type: 'signup' })
        if (error) throw new Error(mensajeError(error))
      },
      async pedirCodigoClave(email) {
        codigoUsado.current = null
        const { error } = await cliente().auth.resetPasswordForEmail(email)
        if (error) throw new Error(mensajeError(error))
      },
      async cambiarClave(email, codigo, password) {
        const { auth } = cliente()
        // El código sirve una sola vez: si falló la contraseña no se vuelve a canjear.
        if (codigoUsado.current !== codigo) {
          setCambiandoClave(true)
          const { error } = await auth.verifyOtp({ email, token: codigo, type: 'recovery' })
          if (error) {
            setCambiandoClave(false)
            throw new Error(mensajeError(error))
          }
          codigoUsado.current = codigo
        }
        const { error } = await auth.updateUser({ password })
        if (error) throw new Error(mensajeError(error))
        codigoUsado.current = null
        setCambiandoClave(false)
      },
      async borrarCuenta(password) {
        const { auth } = cliente()
        const email = session?.user.email
        if (!email) throw new Error('Iniciá sesión de nuevo para borrar la cuenta.')
        if (password !== null) {
          const { error } = await auth.signInWithPassword({ email, password })
          if (error?.code === 'invalid_credentials')
            throw new Error('La contraseña no es correcta.')
          if (error) throw new Error(mensajeError(error))
        }
        await eliminarMiCuenta().catch((causa: Error) => {
          const aviso = mensajeError(causa, 'No se pudo borrar la cuenta. Probá de nuevo.')
          throw new Error(aviso, { cause: causa })
        })
        // El usuario ya no existe: la sesion se cierra solo en el telefono.
        await auth.signOut({ scope: 'local' })
        await limpiarTelefono()
      },
      async salir() {
        await supabase?.auth.signOut()
        await limpiarTelefono()
      },
    }),
    [session, cargando, cambiandoClave],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
