import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Bloqueo } from '../componentes/Bloqueo'
import { AuthProvider } from '../lib/auth'
import { PendientesProvider } from '../lib/pendientes'
import { MAXIMA_EDAD_CACHE, persister, queryClient } from '../lib/queryClient'
import '../lib/supabase'

export default function RootLayout() {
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
                <Stack.Screen
                  name="gasto"
                  options={{ presentation: 'modal', headerShown: true, title: 'Cargar gasto' }}
                />
              </Stack>
            </Bloqueo>
          </PendientesProvider>
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  )
}
