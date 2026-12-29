import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

export function usePreferenciasCuenta() {
  return useQuery({
    queryKey: ['preferencias_cuenta'],
    queryFn: api.obtenerPreferenciasCuenta,
    staleTime: 1000 * 60 * 10,
  })
}

/** true si la cuenta usa la app sin fondos. Mientras carga dice que no. */
export function useSinFondos(): boolean {
  return usePreferenciasCuenta().data?.usaFondos === false
}

/** Cambia el modo. Cambian casi todas las pantallas, asi que se refresca todo. */
export function useGuardarUsaFondos() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.guardarUsaFondos,
    onSuccess: () => queryClient.invalidateQueries(),
  })
}
