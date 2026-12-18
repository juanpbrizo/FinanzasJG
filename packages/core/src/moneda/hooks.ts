import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'
import type { TipoCotizacion } from './cotizaciones'

/** Mas viejas que esto se intentan actualizar solas desde internet. */
const VENCE_MS = 1000 * 60 * 60 * 6

/**
 * F1: cotizaciones del dolar del usuario. Si estan vencidas (o no hay) intenta
 * traerlas de dolarapi.com; si no hay conexion usa las guardadas.
 */
export function useCotizaciones() {
  return useQuery({
    queryKey: ['cotizaciones'],
    queryFn: async () => {
      const guardadas = await api.obtenerCotizaciones()
      const fechas = Object.values(guardadas).map((c) => Date.parse(c.actualizado))
      const vencidas = !fechas.length || Date.now() - Math.min(...fechas) > VENCE_MS
      if (!vencidas) return guardadas
      try {
        await api.actualizarCotizacionesDesdeInternet()
        return await api.obtenerCotizaciones()
      } catch {
        return guardadas
      }
    },
    staleTime: 1000 * 60 * 30,
  })
}

export function useGuardarCotizaciones() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (valores: Partial<Record<TipoCotizacion, number>>) =>
      api.guardarCotizaciones(valores),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cotizaciones'] })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
    },
  })
}

export function useActualizarCotizaciones() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.actualizarCotizacionesDesdeInternet(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cotizaciones'] })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
    },
  })
}
