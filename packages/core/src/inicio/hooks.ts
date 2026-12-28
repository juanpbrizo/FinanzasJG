import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

/** Primer uso. Al terminar cambia casi todo lo que muestra la app. */
export function useConfigurarInicio() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.configurarInicio,
    onSuccess: () => queryClient.invalidateQueries(),
  })
}
