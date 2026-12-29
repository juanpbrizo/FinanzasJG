import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { periodoActual } from '../formatters'
import { useInflacion } from '../inflacion/hooks'
import * as api from './api'
import {
  leerHistoriaDolar,
  urlHistoriaDolar,
  type DolarMensual,
  type DolarSalario,
} from './dolarMensual'
import {
  armarMeses,
  cambiosDeSalario,
  compararConGastos,
  compararConInflacion,
  ultimosMeses,
} from './evolucion'

const claveDolar = (tipo: DolarSalario) => `finanzasjg:dolar-mensual:${tipo}`

/** Dólar promedio por mes. Si no hay conexión usa el último guardado (web). */
export function useDolarMensual(tipo: DolarSalario) {
  return useQuery({
    queryKey: ['dolar_mensual', tipo],
    queryFn: async (): Promise<DolarMensual> => {
      try {
        const respuesta = await fetch(urlHistoriaDolar(tipo))
        if (!respuesta.ok) throw new Error(`La API de cotizaciones respondió ${respuesta.status}`)
        const datos = leerHistoriaDolar(await respuesta.json())
        try {
          globalThis.localStorage?.setItem(claveDolar(tipo), JSON.stringify(datos))
        } catch {
          // Sin almacenamiento: se baja de nuevo la próxima vez.
        }
        return datos
      } catch (error) {
        let texto: string | null | undefined
        try {
          texto = globalThis.localStorage?.getItem(claveDolar(tipo))
        } catch {
          // Sin almacenamiento.
        }
        if (texto) return JSON.parse(texto) as DolarMensual
        throw error
      }
    },
    staleTime: 1000 * 60 * 60 * 12,
    retry: 1,
  })
}

/**
 * Todo lo que muestra la pantalla de ingresos y salario, para la web y la app.
 * La inflación y el dólar vienen de internet: si fallan, el resto se ve igual.
 */
export function useEvolucionIngresos(cantidad: number | null, tipo: DolarSalario) {
  const ingresos = useQuery({
    queryKey: ['ingresos', 'historia'],
    queryFn: api.obtenerHistoriaIngresos,
  })
  const gastos = useGastosPorMes()
  const anteriores = useSalariosAnteriores()
  const inflacion = useInflacion()
  const dolar = useDolarMensual(tipo)
  const actual = periodoActual()

  const calculo = useMemo(() => {
    if (!ingresos.data || !gastos.data || !anteriores.data) return null
    const todos = armarMeses({
      ingresos: ingresos.data,
      gastos: gastos.data,
      anteriores: anteriores.data,
      dolar: dolar.data,
      actual,
    })
    const meses = ultimosMeses(todos, cantidad, actual)
    return {
      todos,
      meses,
      cambios: cambiosDeSalario(todos),
      contraInflacion: inflacion.data ? compararConInflacion(meses, inflacion.data) : null,
      contraGastos: compararConGastos(meses, actual),
    }
  }, [ingresos.data, gastos.data, anteriores.data, dolar.data, inflacion.data, cantidad, actual])

  return {
    calculo,
    cargando: ingresos.isLoading || gastos.isLoading || anteriores.isLoading,
    error: ingresos.error ?? gastos.error ?? anteriores.error,
    inflacion: { cargando: inflacion.isLoading, fallo: inflacion.isError },
    dolar: { cargando: dolar.isLoading, fallo: dolar.isError },
  }
}

function useGastosPorMes() {
  return useQuery({ queryKey: ['resumen', 'gastos'], queryFn: api.obtenerGastosPorMes })
}

/** Si hay meses armados después de este: ahí un aumento también puede aplicarse. */
export function useHayMesesDespues(periodo: string | undefined): boolean {
  const { data } = useGastosPorMes()
  return !!periodo && !!data?.some((m) => m.periodo > periodo)
}

export function useSalariosAnteriores() {
  return useQuery({
    queryKey: ['salarios_anteriores'],
    queryFn: api.obtenerSalariosAnteriores,
  })
}

export function useGuardarSalarioAnterior() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.guardarSalarioAnterior,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salarios_anteriores'] }),
  })
}

export function useBorrarSalarioAnterior() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.borrarSalarioAnterior,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salarios_anteriores'] }),
  })
}

/** Cambia un ingreso fijo en su mes y en los siguientes; devuelve cuántos más cambió. */
export function useEditarIngresoFijo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, fila }: { id: string; fila: api.FilaIngreso }) =>
      api.editarIngresoFijo(id, fila),
    onSuccess: () => {
      for (const clave of ['resumen', 'ingresos', 'analytics_anual', 'cuentas', 'metas']) {
        queryClient.invalidateQueries({ queryKey: [clave] })
      }
    },
  })
}
