import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

// Query keys
const queryKeys = {
  periodo: (periodo: string | null | undefined) => ['periodo', periodo],
  resumen: (periodoId: string | null | undefined) => ['resumen', periodoId],
  fondos: (periodoId: string | null | undefined) => ['fondos', periodoId],
  ingresos: (periodoId: string | null | undefined) => ['ingresos', periodoId],
  fondosPlantilla: () => ['fondosPlantilla'],
}

/**
 * Obtiene un periodo especifico: verifica si existe.
 */
export function usePeriodo(periodo: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.periodo(periodo),
    queryFn: () => api.obtenerPeriodo(periodo as string),
    enabled: !!periodo,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Obtiene el resumen del periodo: ingresos, presupuesto, gasto, dinero sin asignar.
 */
export function useResumenPeriodo(periodoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.resumen(periodoId),
    queryFn: () => api.obtenerResumenPeriodo(periodoId as string),
    enabled: !!periodoId,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Obtiene los fondos mensuales con sus categorias y movimientos del periodo.
 */
export function useFondosMensuales(periodoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.fondos(periodoId),
    queryFn: () => api.obtenerFondosMensuales(periodoId as string),
    enabled: !!periodoId,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Obtiene los ingresos registrados en el periodo.
 */
export function useIngresos(periodoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.ingresos(periodoId),
    queryFn: () => api.obtenerIngresos(periodoId as string),
    enabled: !!periodoId,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Obtiene la plantilla de fondos del usuario (para reutilizar).
 */
export function useFondosPlantilla() {
  return useQuery({
    queryKey: queryKeys.fondosPlantilla(),
    queryFn: api.obtenerFondosPlantilla,
    staleTime: 1000 * 60 * 10,
  })
}

/**
 * Inicializa un periodo: clona fondos, categorias e ingresos fijos.
 * Invalida el resumen y fondos tras completar.
 */
export function useMutateInicializarPeriodo() {
  const queryClient = useQueryClient()

  return useMutation({
    // Se envuelve para evitar que TanStack Query pase su objeto de contexto
    // como segundo argumento (p_arrastrar_saldos).
    mutationFn: (periodo: string) => api.inicializarPeriodo(periodo),
    onSuccess: (periodoId, periodo) => {
      // Invalida las queries relacionadas para que se refresquen.
      queryClient.invalidateQueries({ queryKey: queryKeys.periodo(periodo) })
      // Todos los resumenes: cada mes suma lo que quedo de los anteriores.
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.fondos(periodoId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.ingresos(periodoId) })
      // Al armar el mes se hacen los aportes automaticos.
      queryClient.invalidateQueries({ queryKey: ['frascos'] })
      queryClient.invalidateQueries({ queryKey: ['inversiones'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['fondos_mensuales'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_compra'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compras'] })
    },
  })
}

/**
 * Re-sincroniza los fondos de la plantilla hacia un periodo ya inicializado.
 */
export function useSincronizarFondos() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (periodo: string) => api.sincronizarFondosDesdePlantilla(periodo),
    onSuccess: (_creados, periodo) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.periodo(periodo) })
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
      queryClient.invalidateQueries({ queryKey: ['fondos_mensuales'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_compra'] })
      queryClient.invalidateQueries({ queryKey: ['estado_compras'] })
      queryClient.invalidateQueries({ queryKey: ['ingresos'] })
    },
  })
}

/**
 * Actualiza el presupuesto de un fondo mensual.
 */
export function useActualizarFondoMensual() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      fondoId,
      payload,
    }: {
      fondoId: string
      payload: Parameters<typeof api.actualizarFondoMensual>[1]
    }) => api.actualizarFondoMensual(fondoId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
      queryClient.invalidateQueries({ queryKey: ['ingresos'] })
    },
  })
}

/**
 * Crea un gasto (movimiento simple).
 * Invalida el resumen y los fondos tras completar.
 */
export function useCrearGasto() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.crearGasto,
    onSuccess: () => {
      // Invalida TODO lo que pueda estar afectado.
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
    },
  })
}

/**
 * Edita un gasto existente.
 * Invalida resumen, fondos y movimientos: cambia el gasto del fondo y el total del mes.
 */
export function useActualizarGasto() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      movimientoId,
      payload,
    }: {
      movimientoId: string
      payload: Parameters<typeof api.actualizarGasto>[1]
    }) => api.actualizarGasto(movimientoId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
    },
  })
}

/**
 * Elimina un gasto, reintegrando su monto al disponible del fondo.
 */
export function useEliminarGasto() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.eliminarGasto,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
    },
  })
}

/**
 * Crea un fondo en la plantilla.
 * Invalida la lista de fondos plantilla.
 */
export function useCrearFondoPlantilla() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.crearFondoPlantilla,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fondosPlantilla() })
    },
  })
}

/**
 * Crea una categoria en un fondo plantilla.
 * Invalida la lista de fondos plantilla.
 */
export function useCrearCategoriaPlantilla() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.crearCategoriaPlantilla,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fondosPlantilla() })
    },
  })
}

/**
 * Actualiza un fondo de la plantilla.
 * Invalida la lista de fondos plantilla.
 */
export function useActualizarFondoPlantilla() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      fondoId,
      payload,
    }: {
      fondoId: string
      payload: Parameters<typeof api.actualizarFondoPlantilla>[1]
    }) => api.actualizarFondoPlantilla(fondoId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fondosPlantilla() })
      queryClient.invalidateQueries({ queryKey: ['deudas'] })
    },
  })
}

/**
 * Elimina un fondo plantilla.
 */
export function useEliminarFondoPlantilla() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.eliminarFondoPlantilla,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fondosPlantilla() })
      queryClient.invalidateQueries({ queryKey: ['deudas'] })
    },
  })
}

/**
 * Elimina una categoria plantilla.
 */
export function useEliminarCategoriaPlantilla() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.eliminarCategoriaPlantilla,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.fondosPlantilla() })
    },
  })
}

/**
 * Transfiere un monto entre fondos de un periodo (Fase 3).
 * Invalida el resumen y los fondos tras completar.
 */
export function useTransferirFondos() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.transferirEntreFondos,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
      queryClient.invalidateQueries({ queryKey: ['transferencias'] })
    },
  })
}

/**
 * Cierra un periodo, congelando sus movimientos (Fase 3).
 * Invalida el estado del periodo tras completar.
 */
export function useCerrarPeriodo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.cerrarPeriodo,
    onSuccess: (_, periodo) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.periodo(periodo) })
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['fondos'] })
      queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
      // Las cuotas del periodo cerrado dejan de comprometer limite de tarjeta.
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
    },
  })
}

/**
 * Obtiene el historial de transferencias de un periodo (Fase 3).
 */
export function useHistorialTransferencias(periodoId: string | null | undefined) {
  return useQuery({
    queryKey: ['transferencias', periodoId],
    queryFn: () => api.obtenerHistorialTransferencias(periodoId as string),
    enabled: !!periodoId,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Obtiene todos los movimientos de un período para análisis y exportación (Fase 4).
 */
export function useMovimientosDelPeriodo(periodoId: string | null | undefined) {
  return useQuery({
    queryKey: ['movimientos_periodo', periodoId],
    queryFn: () => api.obtenerMovimientosDelPeriodo(periodoId as string),
    enabled: !!periodoId,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Obtiene datos de analytics anuales (últimos 12 meses) para gráficos (Fase 4).
 */
export function useAnalyticsAnual() {
  return useQuery({
    queryKey: ['analytics_anual'],
    queryFn: api.obtenerAnalyticsAnual,
    staleTime: 1000 * 60 * 10,
  })
}

/**
 * Crea un nuevo ingreso en el periodo.
 * Invalida las queries de resumen e ingresos para reflejar cambios en tiempo real.
 */
export function useCrearIngreso() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.crearIngreso,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['ingresos'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
    },
  })
}

/**
 * Actualiza un ingreso existente.
 * Invalida las queries de resumen e ingresos.
 */
export function useActualizarIngreso() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      ingresoId,
      payload,
    }: {
      ingresoId: string
      payload: Parameters<typeof api.actualizarIngreso>[1]
    }) => api.actualizarIngreso(ingresoId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['ingresos'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
    },
  })
}

/**
 * Elimina un ingreso.
 * Invalida las queries de resumen e ingresos.
 */
export function useEliminarIngreso() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.eliminarIngreso,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumen'] })
      queryClient.invalidateQueries({ queryKey: ['ingresos'] })
      queryClient.invalidateQueries({ queryKey: ['analytics_anual'] })
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['metas'] })
    },
  })
}

/**
 * Reabre un periodo cerrado (RPC `reabrir_periodo`).
 */
export function useReabrirPeriodo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.reabrirPeriodo,
    onSuccess: (_, periodo) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.periodo(periodo) })
      queryClient.invalidateQueries({ queryKey: ['tarjetas_resumen'] })
    },
  })
}

/**
 * Suscripciones y compras en cuotas que no se cobran por no tener categoria.
 */
export function useCargosSinCategoria() {
  return useQuery({
    queryKey: ['cargos_sin_categoria'],
    queryFn: api.obtenerCargosSinCategoria,
  })
}

/**
 * Asigna categoria a un cargo sin categoria.
 */
export function useAsignarCategoriaCargo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: api.asignarCategoriaCargo,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cargos_sin_categoria'] })
      queryClient.invalidateQueries({ queryKey: ['suscripciones'] })
      queryClient.invalidateQueries({ queryKey: ['compras_cuotas'] })
    },
  })
}
