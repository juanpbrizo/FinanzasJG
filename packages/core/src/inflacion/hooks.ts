import { useQuery } from '@tanstack/react-query'
import { leerInflacion, URL_INFLACION, type InflacionMensual } from './ipc'

const CLAVE = 'finanzasjg:inflacion'

/** Último dato bajado, para poder usar la vista ajustada sin conexión. */
function guardada(): InflacionMensual | null {
  try {
    const texto = globalThis.localStorage?.getItem(CLAVE)
    return texto ? (JSON.parse(texto) as InflacionMensual) : null
  } catch {
    return null
  }
}

/**
 * A3: inflación mensual del INDEC. Se baja una vez por día; si falla se usa
 * la última guardada y, si no hay ninguna, el error llega a la pantalla.
 */
export function useInflacion({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['inflacion'],
    enabled,
    queryFn: async () => {
      try {
        const respuesta = await fetch(URL_INFLACION)
        if (!respuesta.ok) throw new Error(`La API de inflación respondió ${respuesta.status}`)
        const datos = leerInflacion(await respuesta.json())
        try {
          globalThis.localStorage?.setItem(CLAVE, JSON.stringify(datos))
        } catch {
          // Sin almacenamiento: se baja de nuevo la próxima vez.
        }
        return datos
      } catch (error) {
        const previa = guardada()
        if (previa) return previa
        throw error
      }
    },
    staleTime: 1000 * 60 * 60 * 12,
    retry: 1,
  })
}
