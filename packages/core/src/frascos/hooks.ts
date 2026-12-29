import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

/** Todo lo que cambia cuando se mueve plata de un frasco. */
const AFECTADAS = ['frascos', 'resumen', 'fondos', 'analytics_anual', 'metas', 'fondosPlantilla']

function useMutacionFrasco<T, R>(mutationFn: (datos: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Tambien si falla: el saldo que mostraba la pantalla podia ser viejo.
    onSettled: () =>
      Promise.all(AFECTADAS.map((clave) => queryClient.invalidateQueries({ queryKey: [clave] }))),
  })
}

export function useFrascos() {
  return useQuery({ queryKey: ['frascos', 'lista'], queryFn: api.obtenerFrascos })
}

export function useMovimientosFrasco(frascoId: string | undefined) {
  return useQuery({
    queryKey: ['frascos', 'movimientos', frascoId],
    queryFn: () => api.obtenerMovimientosFrasco(frascoId as string),
    enabled: !!frascoId,
  })
}

export function useAportesPendientes(periodoId: string | undefined) {
  return useQuery({
    queryKey: ['frascos', 'pendientes', periodoId],
    queryFn: () => api.obtenerAportesPendientes(periodoId as string),
    enabled: !!periodoId,
  })
}

export function useFondosPorConvertir() {
  return useQuery({
    queryKey: ['frascos', 'por_convertir'],
    queryFn: api.obtenerFondosPorConvertir,
  })
}

/** Cómo quedaría la conversión con estos saldos. No guarda nada. */
export function useSimularConversion() {
  return useMutation({
    mutationFn: (fondos: Parameters<typeof api.convertirFondos>[0]) =>
      api.convertirFondos(fondos, true),
  })
}

export const useConvertirFondos = () =>
  useMutacionFrasco((fondos: Parameters<typeof api.convertirFondos>[0]) =>
    api.convertirFondos(fondos, false),
  )
export const useCrearFrasco = () => useMutacionFrasco(api.crearFrasco)
export const useActualizarFrasco = () =>
  useMutacionFrasco(({ id, datos }: { id: string; datos: api.DatosFrasco }) =>
    api.actualizarFrasco(id, datos),
  )
export const useEliminarFrasco = () => useMutacionFrasco(api.eliminarFrasco)
export const useMoverPlataFrasco = () => useMutacionFrasco(api.moverPlataFrasco)
export const useBorrarMovimientoFrasco = () => useMutacionFrasco(api.borrarMovimientoFrasco)
export const useDescartarAporte = () => useMutacionFrasco(api.descartarAporte)
