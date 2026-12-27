import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import * as api from './api'
import { desplazarPeriodo, hoyLocal, periodoActual } from '../formatters'
import { armarResumenes } from './resumenMes'

/**
 * Hooks customizados para tarjetas y compras en cuotas.
 * Integrados con TanStack Query v5 para cache y invalidación.
 */

/** Todo lo que muestra compras, cuotas o los gastos del mes que salen de ellas. */
function refrescarCompras(queryClient: QueryClient) {
  const claves = [
    'compras_cuotas',
    'compra_cuota',
    'cuotas_detalle',
    'movimientos_compra',
    'estado_compra',
    'estado_compras',
    'tarjetas_resumen',
    'resumen',
    'fondos',
    'movimientos_periodo',
    'metas',
    'analytics_anual',
    'cargos_sin_categoria',
  ]
  for (const clave of claves) queryClient.invalidateQueries({ queryKey: [clave] })
}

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

export function useCuotasDetalle(compraId: string | null | undefined) {
  return useQuery({
    queryKey: ['cuotas_detalle', compraId],
    queryFn: () => api.obtenerCuotasDetalle(compraId as string),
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
    onSuccess: () => refrescarCompras(queryClient),
  })
}

/** Corrige una compra ya registrada (tarjeta, monto, cuotas, fecha, categoria). */
export function useEditarCompraCuotas() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      compraId,
      payload,
    }: {
      compraId: string
      payload: Parameters<typeof api.editarCompraCuotas>[1]
    }) => api.editarCompraCuotas(compraId, payload),
    onSuccess: () => refrescarCompras(queryClient),
  })
}

/** Borra una compra con todas sus cuotas. */
export function useEliminarCompraCuotas() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.eliminarCompraCuotas,
    onSuccess: () => refrescarCompras(queryClient),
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
    onSuccess: () => refrescarCompras(queryClient),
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
    onSuccess: () => refrescarCompras(queryClient),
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
    // Las cuotas de un resumen pagado cuentan como pagadas en su compra.
    onSuccess: () => refrescarCompras(queryClient),
  })
}
