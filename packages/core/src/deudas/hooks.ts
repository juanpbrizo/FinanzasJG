import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

/** Todo lo que cambia cuando se carga o se paga una deuda. */
const AFECTADAS = ['deudas', 'resumen', 'fondos', 'analytics_anual', 'cuentas', 'fondosPlantilla']

function useMutacionDeuda<T, R>(mutationFn: (datos: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Tambien si falla: el saldo que mostraba la pantalla podia ser viejo.
    onSettled: () =>
      Promise.all(AFECTADAS.map((clave) => queryClient.invalidateQueries({ queryKey: [clave] }))),
  })
}

export function useDeudas() {
  return useQuery({ queryKey: ['deudas', 'lista'], queryFn: api.obtenerDeudas })
}

export function useMovimientosDeuda(deudaId: string | undefined) {
  return useQuery({
    queryKey: ['deudas', 'movimientos', deudaId],
    queryFn: () => api.obtenerMovimientosDeuda(deudaId as string),
    enabled: !!deudaId,
  })
}

export const useCrearDeuda = () => useMutacionDeuda(api.crearDeuda)
export const useRenombrarDeuda = () =>
  useMutacionDeuda(({ id, nombre }: { id: string; nombre: string }) =>
    api.renombrarDeuda(id, nombre),
  )
export const useCorregirDeuda = () =>
  useMutacionDeuda(({ id, saldo, nota }: { id: string; saldo: number; nota?: string }) =>
    api.corregirDeuda(id, saldo, nota),
  )
export const useEliminarDeuda = () => useMutacionDeuda(api.eliminarDeuda)
export const usePagarDeuda = () => useMutacionDeuda(api.pagarDeuda)
export const useBorrarPagoDeuda = () => useMutacionDeuda(api.borrarPagoDeuda)

export function useFondosDeudaPorConvertir() {
  return useQuery({
    queryKey: ['deudas', 'por_convertir'],
    queryFn: api.obtenerFondosDeudaPorConvertir,
  })
}

/** Cómo quedaría el mes al pasar los fondos. No guarda nada. */
export function useSimularConversionDeuda() {
  return useMutation({
    mutationFn: (deudas: api.Conversion) => api.convertirFondosDeuda(deudas, true),
  })
}

export const useConvertirFondosDeuda = () =>
  useMutacionDeuda((deudas: api.Conversion) => api.convertirFondosDeuda(deudas, false))
