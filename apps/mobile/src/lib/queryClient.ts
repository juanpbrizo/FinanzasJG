import AsyncStorage from '@react-native-async-storage/async-storage'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { QueryClient } from '@tanstack/react-query'

const UNA_SEMANA = 1000 * 60 * 60 * 24 * 7

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      // Lo guardado en el telefono sirve para abrir la app sin conexion.
      gcTime: UNA_SEMANA,
      networkMode: 'offlineFirst',
    },
    // Sin esto, sin red la carga queda "pausada" para siempre; asi falla
    // enseguida y el gasto va a la cola de pendientes.
    mutations: { networkMode: 'always' },
  },
})

/** Copia de las consultas en el telefono para ver el mes sin conexion. */
export const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'finanzasjg:consultas',
  throttleTime: 2000,
})

export const MAXIMA_EDAD_CACHE = UNA_SEMANA
