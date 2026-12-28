import Ionicons from '@expo/vector-icons/Ionicons'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useColores } from '../lib/tema'
import { Texto } from './ui'

const DURACION = 2600

const ContextoAviso = createContext<(texto: string) => void>(() => undefined)

/** Muestra un cartel breve ("Gasto guardado") que se va solo. */
export const useAviso = () => useContext(ContextoAviso)

export function AvisoProvider({ children }: { children: ReactNode }) {
  const c = useColores()
  const insets = useSafeAreaInsets()
  const [aviso, setAviso] = useState<{ texto: string; n: number } | null>(null)
  const [aparicion] = useState(() => new Animated.Value(0))

  const avisar = useCallback((texto: string) => {
    setAviso((a) => ({ texto, n: (a?.n ?? 0) + 1 }))
    AccessibilityInfo.announceForAccessibility(texto)
  }, [])

  useEffect(() => {
    if (!aviso) return
    const mover = (toValue: number) =>
      Animated.timing(aparicion, { toValue, duration: 220, useNativeDriver: true })
    mover(1).start()
    const t = setTimeout(
      () => mover(0).start(({ finished }) => finished && setAviso(null)),
      DURACION,
    )
    return () => clearTimeout(t)
  }, [aviso, aparicion])

  return (
    <ContextoAviso.Provider value={avisar}>
      {children}
      {aviso && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 20,
            right: 20,
            bottom: insets.bottom + 96,
            alignItems: 'center',
            opacity: aparicion,
            transform: [
              { translateY: aparicion.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
            ],
          }}
        >
          <Animated.View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderRadius: 16,
              backgroundColor: c.seleccion,
              elevation: 8,
            }}
          >
            <Ionicons name="checkmark-circle" size={20} color={c.ok} />
            <Texto style={{ color: c.sobreSeleccion, fontWeight: '700', flexShrink: 1 }}>
              {aviso.texto}
            </Texto>
          </Animated.View>
        </Animated.View>
      )}
    </ContextoAviso.Provider>
  )
}
