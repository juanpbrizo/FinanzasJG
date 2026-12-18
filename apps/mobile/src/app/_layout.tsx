// Sentry va primero para capturar errores desde el arranque.
import { envolverConSentry } from '../lib/sentry'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Bloqueo } from '../componentes/Bloqueo'
import { AuthProvider } from '../lib/auth'
import { PendientesProvider } from '../lib/pendientes'
import { MAXIMA_EDAD_CACHE, persister, queryClient } from '../lib/queryClient'
import '../lib/supabase'

const modal = { presentation: 'modal', headerShown: true } as const

function RootLayout() {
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
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="login" />
                <Stack.Screen name="gasto" options={{ ...modal, title: 'Cargar gasto' }} />
                <Stack.Screen name="ingreso" options={{ ...modal, title: 'Cargar ingreso' }} />
                <Stack.Screen
                  name="transferencia"
                  options={{ ...modal, title: 'Mover entre fondos' }}
                />
                <Stack.Screen name="fondo/[id]" options={{ headerShown: true, title: 'Fondo' }} />
                <Stack.Screen
                  name="tarjeta/[id]"
                  options={{ headerShown: true, title: 'Tarjeta' }}
                />
                <Stack.Screen name="tarjeta/editar" options={{ ...modal, title: 'Tarjeta' }} />
                <Stack.Screen
                  name="compra/nueva"
                  options={{ ...modal, title: 'Compra en cuotas' }}
                />
                <Stack.Screen name="compra/[id]" options={{ headerShown: true, title: 'Compra' }} />
                <Stack.Screen
                  name="suscripciones"
                  options={{ headerShown: true, title: 'Suscripciones' }}
                />
                <Stack.Screen name="suscripcion" options={{ ...modal, title: 'Suscripción' }} />
                <Stack.Screen
                  name="plantilla"
                  options={{ headerShown: true, title: 'Plantilla' }}
                />
                <Stack.Screen name="plantilla-fondo" options={{ ...modal, title: 'Fondo' }} />
                <Stack.Screen name="dolar" options={{ headerShown: true, title: 'Dólar' }} />
                <Stack.Screen name="cuenta/[id]" options={{ headerShown: true, title: 'Cuenta' }} />
                <Stack.Screen name="cuenta/editar" options={{ ...modal, title: 'Cuenta' }} />
                <Stack.Screen name="reglas" options={{ headerShown: true, title: 'Reglas' }} />
                <Stack.Screen name="meta" options={{ ...modal, title: 'Meta' }} />
                <Stack.Screen name="mover-plata" options={{ ...modal, title: 'Mover plata' }} />
                <Stack.Screen
                  name="anual"
                  options={{ headerShown: true, title: 'Evolución anual' }}
                />
                <Stack.Screen
                  name="importar"
                  options={{ headerShown: true, title: 'Importar movimientos' }}
                />
              </Stack>
            </Bloqueo>
          </PendientesProvider>
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  )
}

export default envolverConSentry(RootLayout)
