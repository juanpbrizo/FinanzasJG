// Sentry va primero para capturar errores desde el arranque.
import { envolverConSentry } from '../lib/sentry'
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack } from 'expo-router'
import { Pressable, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AvisoProvider } from '../componentes/Aviso'
import { Bloqueo } from '../componentes/Bloqueo'
import { AuthProvider } from '../lib/auth'
import { PendientesProvider } from '../lib/pendientes'
import { MAXIMA_EDAD_CACHE, persister, queryClient } from '../lib/queryClient'
import '../lib/supabase'
import { FUENTES, useColores } from '../lib/tema'
import { volver } from '../lib/volver'

/** En iPhone un modal no trae botón para salir: esta cruz va en todos. */
function BotonCerrar() {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cerrar"
      hitSlop={8}
      onPress={volver}
      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name="close" size={24} color={c.texto} />
    </Pressable>
  )
}

const modal = {
  presentation: 'modal',
  headerShown: true,
  headerLeft: () => <BotonCerrar />,
} as const

function RootLayout() {
  const c = useColores()
  // Si la fuente tarda o falla, la app sigue con la del sistema.
  const [fuentesListas, errorFuentes] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  })
  if (!fuentesListas && !errorFuentes) return <View style={{ flex: 1, backgroundColor: c.fondo }} />

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister, maxAge: MAXIMA_EDAD_CACHE }}
      >
        <AuthProvider>
          <PendientesProvider>
            <StatusBar style="auto" />
            <Bloqueo>
              <AvisoProvider>
                <Stack
                  screenOptions={{
                    headerShown: false,
                    headerStyle: { backgroundColor: c.fondo },
                    headerShadowVisible: false,
                    headerTintColor: c.texto,
                    headerTitleStyle: { fontFamily: FUENTES.extra, fontSize: 17 },
                    headerBackButtonDisplayMode: 'minimal',
                    contentStyle: { backgroundColor: c.fondo },
                  }}
                >
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="login" />
                  <Stack.Screen
                    name="bienvenida"
                    options={{ headerShown: true, title: 'Armá tu mes' }}
                  />
                  <Stack.Screen
                    name="mis-datos"
                    options={{ headerShown: true, title: 'Mis datos' }}
                  />
                  <Stack.Screen
                    name="borrar-cuenta"
                    options={{ headerShown: true, title: 'Borrar mi cuenta' }}
                  />
                  <Stack.Screen name="cargar" options={{ ...modal, title: 'Cargar gasto' }} />
                  <Stack.Screen name="gasto" options={{ ...modal, title: 'Cargar gasto' }} />
                  <Stack.Screen name="ingreso" options={{ ...modal, title: 'Cargar ingreso' }} />
                  <Stack.Screen
                    name="transferencia"
                    options={{ ...modal, title: 'Pasar plata a un fondo' }}
                  />
                  <Stack.Screen name="fondo/[id]" options={{ headerShown: true, title: 'Fondo' }} />
                  <Stack.Screen name="tag" options={{ headerShown: true, title: 'Gastos' }} />
                  <Stack.Screen
                    name="tarjeta/[id]"
                    options={{ headerShown: true, title: 'Tarjeta' }}
                  />
                  <Stack.Screen name="tarjeta/editar" options={{ ...modal, title: 'Tarjeta' }} />
                  <Stack.Screen
                    name="compra/nueva"
                    options={{ ...modal, title: 'Compra en cuotas' }}
                  />
                  <Stack.Screen
                    name="compra/[id]"
                    options={{ headerShown: true, title: 'Compra' }}
                  />
                  <Stack.Screen
                    name="servicios"
                    options={{ headerShown: true, title: 'Servicios' }}
                  />
                  <Stack.Screen name="servicio" options={{ ...modal, title: 'Servicio' }} />
                  <Stack.Screen
                    name="servicio-monto"
                    options={{ ...modal, title: 'Cambiar monto' }}
                  />
                  <Stack.Screen
                    name="suscripcion"
                    options={{ ...modal, title: 'Editar suscripción' }}
                  />
                  <Stack.Screen
                    name="plantilla"
                    options={{ headerShown: true, title: 'Fondos y categorías' }}
                  />
                  <Stack.Screen name="plantilla-fondo" options={{ ...modal, title: 'Fondo' }} />
                  <Stack.Screen name="dolar" options={{ headerShown: true, title: 'Dólar' }} />
                  <Stack.Screen
                    name="cuenta/[id]"
                    options={{ headerShown: true, title: 'Cuenta' }}
                  />
                  <Stack.Screen name="cuenta/editar" options={{ ...modal, title: 'Cuenta' }} />
                  <Stack.Screen
                    name="frasco/[id]"
                    options={{ headerShown: true, title: 'Frasco' }}
                  />
                  <Stack.Screen name="frasco/editar" options={{ ...modal, title: 'Frasco' }} />
                  <Stack.Screen
                    name="frasco/mover"
                    options={{ ...modal, title: 'Guardar en un frasco' }}
                  />
                  <Stack.Screen name="deuda/[id]" options={{ headerShown: true, title: 'Deuda' }} />
                  <Stack.Screen name="deuda/editar" options={{ ...modal, title: 'Deuda' }} />
                  <Stack.Screen
                    name="deuda/corregir"
                    options={{ ...modal, title: 'Corregir saldo' }}
                  />
                  <Stack.Screen
                    name="deuda/pagar"
                    options={{ ...modal, title: 'Abonar a la deuda' }}
                  />
                  <Stack.Screen
                    name="convertir-ahorro"
                    options={{ ...modal, title: 'Pasar ahorros a frascos' }}
                  />
                  <Stack.Screen
                    name="inversion/[id]"
                    options={{ headerShown: true, title: 'Inversión' }}
                  />
                  <Stack.Screen
                    name="inversion/editar"
                    options={{ ...modal, title: 'Inversión' }}
                  />
                  <Stack.Screen name="inversion/mover" options={{ ...modal, title: 'Invertir' }} />
                  <Stack.Screen
                    name="inversion/ajustar"
                    options={{ ...modal, title: 'Ajustar capital' }}
                  />
                  <Stack.Screen
                    name="simulador"
                    options={{ headerShown: true, title: 'Simulador' }}
                  />
                  <Stack.Screen
                    name="convertir-deudas"
                    options={{ ...modal, title: 'Pasar fondos a Deudas' }}
                  />
                  <Stack.Screen
                    name="convertir-inversiones"
                    options={{ ...modal, title: 'Pasar fondos a inversiones' }}
                  />
                  <Stack.Screen name="reglas" options={{ headerShown: true, title: 'Reglas' }} />
                  <Stack.Screen name="meta" options={{ ...modal, title: 'Meta' }} />
                  <Stack.Screen name="mover-plata" options={{ ...modal, title: 'Transferir' }} />
                  <Stack.Screen
                    name="salario"
                    options={{ headerShown: true, title: 'Ingresos y salario' }}
                  />
                  <Stack.Screen
                    name="salario-anterior"
                    options={{ ...modal, title: 'Salarios anteriores' }}
                  />
                  <Stack.Screen
                    name="anual"
                    options={{ headerShown: true, title: 'Evolución anual' }}
                  />
                  <Stack.Screen
                    name="importar"
                    options={{ headerShown: true, title: 'Importar movimientos' }}
                  />
                </Stack>
              </AvisoProvider>
            </Bloqueo>
          </PendientesProvider>
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  )
}

export default envolverConSentry(RootLayout)
