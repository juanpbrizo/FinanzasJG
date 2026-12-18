import * as LocalAuthentication from 'expo-local-authentication'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, View } from 'react-native'
import { leerPreferencias } from '../lib/preferencias'
import { useColores } from '../lib/tema'
import { Boton, Texto } from './ui'

/** Tiempo en segundo plano a partir del cual se vuelve a pedir la huella. */
const GRACIA_MS = 60_000

/** Confirma que el telefono tiene huella o rostro (o al menos PIN) configurado. */
export async function bloqueoDisponible(): Promise<boolean> {
  const [hardware, nivel] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.getEnrolledLevelAsync(),
  ])
  return hardware && nivel !== LocalAuthentication.SecurityLevel.NONE
}

export async function autenticar(motivo = 'Desbloquear FinanzasJG'): Promise<boolean> {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage: motivo,
    cancelLabel: 'Cancelar',
    // Si la huella falla, deja usar el PIN o patron del telefono.
    disableDeviceFallback: false,
  })
  return r.success
}

/**
 * N2: tapa la app hasta que se valide la huella / Face ID, al abrirla y al
 * volver despues de un minuto en segundo plano. Solo si esta activado en Ajustes.
 */
export function Bloqueo({ children }: { children: ReactNode }) {
  const c = useColores()
  const [bloqueada, setBloqueada] = useState(true)
  const [activo, setActivo] = useState<boolean | null>(null)
  const salioEn = useRef<number | null>(null)

  const desbloquear = useCallback(async () => {
    if (await autenticar()) setBloqueada(false)
  }, [])

  useEffect(() => {
    leerPreferencias().then(({ bloqueo }) => {
      setActivo(bloqueo)
      if (bloqueo) desbloquear()
      else setBloqueada(false)
    })
  }, [desbloquear])

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (estado) => {
      if (estado === 'background') {
        salioEn.current = Date.now()
        return
      }
      if (estado !== 'active' || salioEn.current === null) return
      const fuera = Date.now() - salioEn.current
      salioEn.current = null
      const { bloqueo } = await leerPreferencias()
      setActivo(bloqueo)
      if (bloqueo && fuera > GRACIA_MS) {
        setBloqueada(true)
        desbloquear()
      }
    })
    return () => sub.remove()
  }, [desbloquear])

  if (activo === null) return null
  if (!activo || !bloqueada) return <>{children}</>

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.fondo,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        gap: 16,
      }}
    >
      <Texto variante="titulo">FinanzasJG</Texto>
      <Texto tenue style={{ textAlign: 'center' }}>
        La app está bloqueada.
      </Texto>
      <View style={{ alignSelf: 'stretch' }}>
        <Boton titulo="Desbloquear" onPress={desbloquear} />
      </View>
    </View>
  )
}
