import { useQuery } from '@tanstack/react-query'
import { desplazarPeriodo } from '../formatters'
import { obtenerGastosEntre } from './api'
import { compararConMesesAnteriores } from './comparacion'

/**
 * A2: gasto por fondo del mes contra el mes anterior y el promedio de 3 meses.
 * Usa el prefijo 'movimientos_periodo' para refrescarse al cargar/editar gastos.
 */
export function useComparacionMeses(periodo: string | null | undefined) {
  return useQuery({
    queryKey: ['movimientos_periodo', 'comparacion', periodo],
    queryFn: async () => {
      const gastos = await obtenerGastosEntre(
        desplazarPeriodo(periodo as string, -3),
        periodo as string,
      )
      return compararConMesesAnteriores(gastos, periodo as string)
    },
    enabled: !!periodo,
    staleTime: 1000 * 60 * 5,
  })
}
