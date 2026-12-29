import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useInflacion } from '../inflacion/hooks'
import type { Moneda } from '../moneda/cotizaciones'
import * as api from './api'
import { inflacionUltimoAnio } from './calcular'

/** Todo lo que cambia cuando se mueve plata de una inversión. */
const AFECTADAS = [
  'inversiones',
  'resumen',
  'fondos',
  'analytics_anual',
  'metas',
  'fondosPlantilla',
]

function useMutacionInversion<T, R>(mutationFn: (datos: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Tambien si falla: el saldo que mostraba la pantalla podia ser viejo.
    onSettled: () =>
      Promise.all(AFECTADAS.map((clave) => queryClient.invalidateQueries({ queryKey: [clave] }))),
  })
}

export function useInversiones() {
  return useQuery({ queryKey: ['inversiones', 'lista'], queryFn: api.obtenerInversiones })
}

export function useHistoriaInversion(inversionId: string | undefined) {
  return useQuery({
    queryKey: ['inversiones', 'historia', inversionId],
    queryFn: () => api.obtenerHistoriaInversion(inversionId as string),
    enabled: !!inversionId,
  })
}

export function useAportesPendientesInversion(periodoId: string | undefined) {
  return useQuery({
    queryKey: ['inversiones', 'pendientes', periodoId],
    queryFn: () => api.obtenerAportesPendientesInversion(periodoId as string),
    enabled: !!periodoId,
  })
}

export function useFondosInversionPorConvertir() {
  return useQuery({
    queryKey: ['inversiones', 'por_convertir'],
    queryFn: api.obtenerFondosInversionPorConvertir,
  })
}

/** Cómo quedaría la conversión con estos saldos. No guarda nada. */
export function useSimularConversionInversion() {
  return useMutation({
    mutationFn: (fondos: api.FondoAConvertir[]) => api.convertirFondosInversion(fondos, true),
  })
}

export const useConvertirFondosInversion = () =>
  useMutacionInversion((fondos: api.FondoAConvertir[]) =>
    api.convertirFondosInversion(fondos, false),
  )
export const useCrearInversion = () => useMutacionInversion(api.crearInversion)
export const useActualizarInversion = () =>
  useMutacionInversion(({ id, datos }: { id: string; datos: api.DatosInversion }) =>
    api.actualizarInversion(id, datos),
  )
export const useEliminarInversion = () => useMutacionInversion(api.eliminarInversion)
export const useMoverPlataInversion = () => useMutacionInversion(api.moverPlataInversion)
export const useBorrarMovimientoInversion = () =>
  useMutacionInversion(api.borrarMovimientoInversion)
export const useAjustarInversion = () => useMutacionInversion(api.ajustarInversion)
export const useBorrarAjusteInversion = () => useMutacionInversion(api.borrarAjusteInversion)
export const useDescartarAporteInversion = () => useMutacionInversion(api.descartarAporteInversion)

/**
 * El control de "Descontar la inflación": propone la de los últimos 12 meses,
 * de Argentina o de Estados Unidos según la moneda, y se puede cambiar.
 */
export function useDescontarInflacion(moneda: Moneda) {
  const [activa, setActiva] = useState(false)
  const [escrita, setEscrita] = useState<{ moneda: Moneda; texto: string } | null>(null)
  const { data, isLoading, isError } = useInflacion({ moneda, enabled: activa })
  const propuesta = data ? inflacionUltimoAnio(data) : null
  const propia = escrita?.moneda === moneda ? escrita.texto : null
  const anual =
    propia === null ? (propuesta?.anual ?? 0) : Number(propia.trim().replace(',', '.') || 'x')
  const valida = Number.isFinite(anual) && anual > -100 && anual <= 1000
  return {
    activa,
    setActiva,
    texto:
      propia ?? (propuesta ? String(Math.round(propuesta.anual * 10) / 10).replace('.', ',') : ''),
    setTexto: (texto: string) => setEscrita({ moneda, texto }),
    /** Inflación anual a descontar, en %: 0 si está apagado o falta el dato. */
    anual: activa && valida ? anual : 0,
    /** Los meses ya publicados, para lo que ya pasó. */
    publicada: activa ? data : undefined,
    fuente: moneda === 'USD' ? 'Estados Unidos (BLS)' : 'Argentina (INDEC)',
    ultimoMes: propuesta?.ultimoMes ?? null,
    cargando: isLoading,
    sinDatos: isError,
    error: activa && !isLoading && !valida ? 'Revisá la inflación por año.' : null,
  }
}
