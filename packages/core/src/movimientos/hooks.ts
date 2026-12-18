import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { buscarMovimientos } from './api'
import { normalizarFiltros, type FiltrosMovimientos } from './filtros'

/** Devuelve `valor` recien cuando dejo de cambiar durante `ms`. */
export function useDebounce<T>(valor: T, ms = 300): T {
  const [estable, setEstable] = useState(valor)
  useEffect(() => {
    const t = setTimeout(() => setEstable(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return estable
}

export function useBuscarMovimientos(filtros: Partial<FiltrosMovimientos>) {
  const normalizados = normalizarFiltros(filtros)
  return useQuery({
    // Se usa la clave 'movimientos_periodo' como prefijo para que crear,
    // editar o borrar un gasto (que ya la invalidan) refresque la busqueda.
    queryKey: ['movimientos_periodo', 'busqueda', normalizados],
    queryFn: () => buscarMovimientos(normalizados),
    placeholderData: keepPreviousData,
  })
}
