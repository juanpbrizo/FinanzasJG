import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

/** Crear un servicio o cambiar su monto puede tocar los cobros de este mes. */
const AFECTADAS = [
  'servicios',
  'resumen',
  'fondos',
  'cuentas',
  'movimientos_periodo',
  'analytics_anual',
  'cotizaciones',
]

function useMutacionServicio<T>(mutationFn: (datos: T) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all(AFECTADAS.map((clave) => queryClient.invalidateQueries({ queryKey: [clave] }))),
  })
}

export function useServicios() {
  return useQuery({ queryKey: ['servicios'], queryFn: api.obtenerServicios })
}

export const useCrearServicio = () => useMutacionServicio(api.crearServicio)
export const useActualizarServicio = () =>
  useMutacionServicio(({ id, datos }: { id: string; datos: api.DatosServicio }) =>
    api.actualizarServicio(id, datos),
  )
export const usePausarServicio = () =>
  useMutacionServicio(({ id, activo }: { id: string; activo: boolean }) =>
    api.pausarServicio(id, activo),
  )
export const useCambiarMontoServicio = () =>
  useMutacionServicio(({ id, datos }: { id: string; datos: api.DatosMonto }) =>
    api.cambiarMontoServicio(id, datos),
  )
export const useCancelarCambioServicio = () =>
  useMutacionServicio(({ id, desde }: { id: string; desde: string }) =>
    api.cancelarCambioServicio(id, desde),
  )
export const useEliminarServicio = () => useMutacionServicio(api.eliminarServicio)
