import Ionicons from '@expo/vector-icons/Ionicons'
import type { ColorValue } from 'react-native'
import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import * as QuickActions from 'expo-quick-actions'
import { useQuickActionRouting } from 'expo-quick-actions/router'
import { useEffect } from 'react'
import { useResumenesAPagar } from '@finanzasjg/core/tarjetas/hooks'
import { Cargando } from '../../componentes/ui'
import { programarAvisosVencimiento } from '../../lib/avisos'
import { avisosDeVencimiento } from '../../lib/vencimientos'
import { useAuth } from '../../lib/auth'
import { useColores } from '../../lib/tema'

type NombreIcono = keyof typeof Ionicons.glyphMap

function icono(nombre: NombreIcono) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={nombre} color={color as string} size={size} />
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
  useAccesoRapido()
  useAvisosVencimiento(Boolean(session))

  if (cargando) return <Cargando />
  if (!session) return <Redirect href="/login" />

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.texto,
        tabBarInactiveTintColor: c.textoTenue,
        tabBarStyle: { backgroundColor: c.tarjeta, borderTopColor: c.borde },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Mes', tabBarIcon: icono('calendar-outline') }} />
      <Tabs.Screen
        name="movimientos"
        options={{ title: 'Movimientos', tabBarIcon: icono('search-outline') }}
      />
      <Tabs.Screen
        name="cuentas"
        options={{ title: 'Cuentas', tabBarIcon: icono('wallet-outline') }}
      />
      <Tabs.Screen
        name="tarjetas"
        options={{ title: 'Tarjetas', tabBarIcon: icono('card-outline') }}
      />
      <Tabs.Screen
        name="ajustes"
        options={{ title: 'Ajustes', tabBarIcon: icono('settings-outline') }}
      />
    </Tabs>
  )
}
