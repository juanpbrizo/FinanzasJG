import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

export function useImportarMovimientos() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.importarMovimientos,
    onSuccess: () => {
      for (const key of [
        'resumen',
        'fondos',
        'movimientos_periodo',
        'analytics_anual',
        'ingresos',
        'cuentas',
        'metas',
        'movimientos',
      ]) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
  })
}
