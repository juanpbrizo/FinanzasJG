import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

export function useReglas() {
  return useQuery({ queryKey: ['reglas'], queryFn: api.obtenerReglas, staleTime: 1000 * 60 * 5 })
}

export function useGuardarRegla() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      patron,
      categoriaPlantillaId,
    }: {
      patron: string
      categoriaPlantillaId: string
    }) => api.guardarRegla(patron, categoriaPlantillaId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reglas'] }),
  })
}

export function useEliminarRegla() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.eliminarRegla,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reglas'] }),
  })
}
