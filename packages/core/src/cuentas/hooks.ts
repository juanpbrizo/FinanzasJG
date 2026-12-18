import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CambiosFila } from '../tipos'
import * as api from './api'
import type { MovimientoCuentaNuevo } from './conciliar'

/** Cualquier cambio de plata puede mover los saldos. */
function useInvalidarCuentas() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: ['cuentas'] })
  }
}

export function useSaldosCuentas() {
  return useQuery({ queryKey: ['cuentas', 'saldos'], queryFn: api.obtenerSaldosCuentas })
}

export function useActividadCuenta(cuenta: { id: string; moneda: string } | null | undefined) {
  return useQuery({
    queryKey: ['cuentas', 'actividad', cuenta?.id],
    queryFn: () => api.obtenerActividadCuenta(cuenta as { id: string; moneda: string }),
    enabled: !!cuenta,
  })
}

export function useCrearCuenta() {
  const invalidar = useInvalidarCuentas()
  return useMutation({ mutationFn: api.crearCuenta, onSuccess: invalidar })
}

export function useActualizarCuenta() {
  const invalidar = useInvalidarCuentas()
  return useMutation({
    mutationFn: ({ id, cambios }: { id: string; cambios: CambiosFila<'cuentas'> }) =>
      api.actualizarCuenta(id, cambios),
    onSuccess: invalidar,
  })
}

export function useEliminarCuenta() {
  const invalidar = useInvalidarCuentas()
  return useMutation({ mutationFn: api.eliminarCuenta, onSuccess: invalidar })
}

export function useRegistrarMovimientoCuenta() {
  const invalidar = useInvalidarCuentas()
  return useMutation({
    mutationFn: (mov: MovimientoCuentaNuevo) => api.registrarMovimientoCuenta(mov),
    onSuccess: invalidar,
  })
}

export function useEliminarMovimientoCuenta() {
  const invalidar = useInvalidarCuentas()
  return useMutation({ mutationFn: api.eliminarMovimientoCuenta, onSuccess: invalidar })
}
