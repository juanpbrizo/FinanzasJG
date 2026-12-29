import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, View, type ColorValue } from 'react-native'
import { Redirect, router } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import * as QuickActions from 'expo-quick-actions'
import { useQuickActionRouting } from 'expo-quick-actions/router'
import { useEffect } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useResumenesAPagar } from '@finanzasjg/core/tarjetas/hooks'
import { Cargando } from '../../componentes/ui'
import { programarAvisosVencimiento } from '../../lib/avisos'
import { avisosDeVencimiento } from '../../lib/vencimientos'
import { useAuth } from '../../lib/auth'
import { FUENTES, useColores } from '../../lib/tema'

type NombreIcono = keyof typeof Ionicons.glyphMap

function icono(nombre: NombreIcono, activo: NombreIcono) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={focused ? activo : nombre} color={color as string} size={size} />
  )
}

/** Botón + central: abre la carga (gasto, ingreso o cuotas) desde cualquier pestaña. */
function BotonCargar() {
  const c = useColores()
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cargar"
        onPress={() => router.push('/cargar')}
        style={({ pressed }) => ({
          marginTop: -22,
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: c.primario,
          borderWidth: 4,
          borderColor: c.fondo,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pressed ? 0.94 : 1 }],
          shadowColor: c.primario,
          shadowOpacity: 0.35,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        })}
      >
        <Ionicons name="add" size={30} color={c.sobrePrimario} />
      </Pressable>
    </View>
  )
}

/**
 * N3: acceso rapido "Cargar gasto" al mantener apretado el icono de la app.
 * En Expo Go no hace nada (necesita la app instalada).
 */
function useAccesoRapido() {
  useQuickActionRouting()
  useEffect(() => {
    QuickActions.setItems([
      {
        id: 'cargar-gasto',
        title: 'Cargar gasto',
        icon: 'symbol:plus.circle',
        params: { href: '/gasto' },
      },
    ]).catch(() => undefined)
  }, [])
}

/** N1 + F4: mantiene programados los avisos de vencimiento de tarjetas. */
function useAvisosVencimiento(activo: boolean) {
  const { data } = useResumenesAPagar({ enabled: activo })
  useEffect(() => {
    if (!data) return
    programarAvisosVencimiento(avisosDeVencimiento(data, new Date())).catch(() => undefined)
  }, [data])
}

export default function LayoutPestanas() {
  const { session, cargando } = useAuth()
  const c = useColores()
  const insets = useSafeAreaInsets()
  useAccesoRapido()
  useAvisosVencimiento(Boolean(session))

  if (cargando) return <Cargando />
  if (!session) return <Redirect href="/login" />

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primario,
        tabBarInactiveTintColor: c.textoTenue,
        tabBarLabelStyle: { fontFamily: FUENTES.negrita, fontSize: 10.5 },
        tabBarStyle: {
          backgroundColor: c.tarjeta,
          borderTopColor: c.borde,
          height: 62 + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom + 6,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Mes', tabBarIcon: icono('calendar-outline', 'calendar') }}
      />
      <Tabs.Screen
        name="movimientos"
        options={{ title: 'Movimientos', tabBarIcon: icono('list-outline', 'list') }}
      />
      <Tabs.Screen
        name="nuevo"
        options={{ title: 'Cargar', tabBarButton: () => <BotonCargar /> }}
      />
      <Tabs.Screen
        name="cuentas"
        options={{ title: 'Mi plata', tabBarIcon: icono('wallet-outline', 'wallet') }}
      />
      <Tabs.Screen
        name="tarjetas"
        options={{ title: 'Tarjetas', tabBarIcon: icono('card-outline', 'card') }}
      />
      {/* Ajustes se abre desde el avatar de la pantalla Mes. */}
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes', href: null }} />
    </Tabs>
  )
}
