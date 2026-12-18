import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'
import { desplazarPeriodo, hoyLocal, periodoActual } from '../formatters'
import { armarResumenes } from './resumenMes'

/**
 * Hooks customizados para tarjetas y compras en cuotas.
 * Integrados con TanStack Query v5 para cache y invalidación.
 */

// ============================================================================
// QUERY HOOKS (Lectura)
// ============================================================================

export function useTarjetas() {
  return useQuery({
    queryKey: ['tarjetas'],
    queryFn: api.obtenerTarjetas,
    staleTime: 1000 * 60, // 1 minuto
  })
}

export function useTarjeta(tarjetaId: string | null | undefined) {
  return useQuery({
    queryKey: ['tarjeta', tarjetaId],
    queryFn: () => api.obtenerTarjeta(tarjetaId as string),
    staleTime: 1000 * 60,
    enabled: !!tarjetaId,
  })
}

export function useComprasCuotas(tarjetaId: string | null = null) {
  return useQuery({
    queryKey: ['compras_cuotas', tarjetaId],
    queryFn: () => api.obtenerComprasCuotas(tarjetaId),
    staleTime: 1000 * 60,
  })
}

export function useCompraCuota(compraId: string | null | undefined) {
  return useQuery({
    queryKey: ['compra_cuota', compraId],
    queryFn: () => api.obtenerCompraCuota(compraId as string),
    staleTime: 1000 * 60,
    enabled: !!compraId,
  })
}

export function useMovimientosCompraCuotas(compraId: string | null | undefined) {
  return useQuery({
    queryKey: ['movimientos_compra', compraId],
    queryFn: () => api.obtenerMovimientosCompraCuotas(compraId as string),
    staleTime: 1000 * 60,
    enabled: !!compraId,
  })
}

export function useEstadoCompraCuotas(compraId: string | null | undefined) {
  return useQuery({
    queryKey: ['estado_compra', compraId],
    queryFn: () => api.obtenerEstadoCompraCuotas(compraId as string),
    staleTime: 1000 * 60,
    enabled: !!compraId,
  })
}

export function useEstadoComprasCuotas(tarjetaId: string | null = null) {
  return useQuery({
    queryKey: ['estado_compras', tarjetaId],
    queryFn: () => api.obtenerEstadoComprasCuotas(tarjetaId),
    staleTime: 1000 * 60,
  })
}

/**
 * Límite / comprometido / disponible de todas las tarjetas, indexado por id.
 */
export function useResumenTarjetas() {
  return useQuery({
    queryKey: ['tarjetas_resumen'],
    queryFn: api.obtenerResumenTarjetas,
    staleTime: 1000 * 60,
  })
}

/**
 * Movimientos de varias compras en cuotas, aplanados en un unico array.
 * @param {string[]} compraIds
 */
export function useMovimientosDeCompras(compraIds = []) {
  return useQueries({
    queries: compraIds.map((id) => ({
      queryKey: ['movimientos_compra', id],
      queryFn: () => api.obtenerMovimientosCompraCuotas(id),
      staleTime: 1000 * 60,
    })),
    combine: (results) => results.flatMap((result) => result.data ?? []),
  })
}

// ============================================================================
// MUTATION HOOKS (Escritura)
// ============================================================================

export function useCrearTarjeta() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.crearTarjeta,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tarjetas'] })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
    },
  })
}

export function useActualizarTarjeta() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      tarjetaId,
      payload,
    }: {
      tarjetaId: string
      payload: Parameters<typeof api.actualizarTarjeta>[1]
    }) => api.actualizarTarjeta(tarjetaId, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['tarjetas'] })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
      if (data?.id) {
        queryClient.invalidateQueries({ queryKey: ['tarjeta', data.id] })
      }
    },
  })
}

export function useEliminarTarjeta() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.eliminarTarjeta,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tarjetas'] })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
      queryClient.invalidateQueries({ queryKey: ['compras_cuotas'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compras'] })
    },
  })
}

export function useRegistrarCompraCuotas() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.registrarCompraCuotas,
    onSuccess: () => {
      // Invalida listas de compras
      queryClient.invalidateQueries({ queryKey: ['compras_cuotas'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compras'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_compra'] })

      // El comprometido de la tarjeta sube por el monto total de la compra
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })

      // Invalida resúmenes de presupuesto (nueva compra afecta proyecciones)
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
    },
  })
}

export function useActualizarCuotaIndividual() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      movimientoId,
      nuevoMonto,
    }: {
      movimientoId: string
      nuevoMonto: Parameters<typeof api.actualizarCuotaIndividual>[1]
    }) => api.actualizarCuotaIndividual(movimientoId, nuevoMonto),
    onSuccess: () => {
      // Invalida movimientos y estados
      queryClient.invalidateQueries({ queryKey: ['movimientos_compra'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compra'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compras'] })

      // Invalida resúmenes (cambio en gasto afecta dashboards)
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
    },
  })
}

export function useRecalcularCuotasPendientes() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      compraId,
      nuevoSaldo,
    }: {
      compraId: string
      nuevoSaldo: Parameters<typeof api.recalcularCuotasPendientes>[1]
    }) => api.recalcularCuotasPendientes(compraId, nuevoSaldo),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['compras_cuotas'] })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_compra'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compra'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compras'] })
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
    },
  })
}

/**
 * F4: proximo resumen a pagar de cada tarjeta. Empieza un mes atras para tomar
 * los consumos que se pagan el mes que viene. La clave arranca con 'fondos'
 * para refrescarse al cargar gastos, compras o suscripciones.
 */
export function useResumenesAPagar({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    enabled,
    queryKey: ['fondos', 'resumenes_a_pagar'],
    queryFn: async () => {
      const desde = desplazarPeriodo(periodoActual(), -1)
      const [tarjetas, cargos, pagados] = await Promise.all([
        api.obtenerTarjetas(),
        api.obtenerCargosCredito(desde),
        api.obtenerResumenesPagados(desde),
      ])
      return armarResumenes(
        tarjetas.filter((t) => t.activa),
        cargos,
        hoyLocal(),
        pagados,
      )
    },
    staleTime: 1000 * 60 * 5,
  })
}

/** F4: marca o desmarca como pagado el resumen de una tarjeta en un mes. */
export function useMarcarResumenPagado() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      tarjetaId,
      periodoPago,
      pagado,
    }: {
      tarjetaId: string
      periodoPago: string
      pagado: boolean
    }) => api.marcarResumenPagado(tarjetaId, periodoPago, pagado),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fondos', 'resumenes_a_pagar'] })
    },
  })
}
