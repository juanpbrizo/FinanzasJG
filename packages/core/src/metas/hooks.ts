import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

export function useMetas() {
  return useQuery({ queryKey: ['metas'], queryFn: api.obtenerMetas })
}

export function useGuardarMeta() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      plantillaId,
      meta,
    }: {
      plantillaId: string
      meta: Parameters<typeof api.guardarMeta>[1]
    }) => api.guardarMeta(plantillaId, meta),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['metas'] })
      queryClient.invalidateQueries({ queryKey: ['fondos_plantilla'] })
    },
  })
}
