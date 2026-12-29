import { useQuery } from '@tanstack/react-query'
import type { Moneda } from '../moneda/cotizaciones'
import { leerCpiUsa, URL_CPI_USA } from './cpi'
import { leerInflacion, URL_INFLACION, type InflacionMensual } from './ipc'

const FUENTES = {
  ARS: {
    clave: 'finanzasjg:inflacion',
    queryKey: ['inflacion'],
    bajar: async () => leerInflacion(await (await pedir(URL_INFLACION)).json()),
  },
  USD: {
    clave: 'finanzasjg:inflacion_usd',
    queryKey: ['inflacion', 'USD'],
    bajar: async () => leerCpiUsa(await (await pedir(URL_CPI_USA)).text()),
  },
}

async function pedir(url: string) {
  const respuesta = await fetch(url)
  if (!respuesta.ok) throw new Error(`La API de inflación respondió ${respuesta.status}`)
  return respuesta
}

/** Último dato bajado, para poder usar la vista ajustada sin conexión. */
function guardada(clave: string): InflacionMensual | null {
  try {
    const texto = globalThis.localStorage?.getItem(clave)
    return texto ? (JSON.parse(texto) as InflacionMensual) : null
  } catch {
    return null
  }
}

/**
 * A3: inflación mensual, del INDEC para los pesos o de Estados Unidos para los
 * dólares. Se baja una vez por día; si falla se usa la última guardada y, si no
 * hay ninguna, el error llega a la pantalla.
 */
export function useInflacion({
  enabled = true,
  moneda = 'ARS',
}: { enabled?: boolean; moneda?: Moneda } = {}) {
  const { clave, queryKey, bajar } = FUENTES[moneda]
  return useQuery({
    queryKey,
    enabled,
    queryFn: async () => {
      try {
        const datos = await bajar()
        try {
          globalThis.localStorage?.setItem(clave, JSON.stringify(datos))
        } catch {
          // Sin almacenamiento: se baja de nuevo la próxima vez.
        }
        return datos
      } catch (error) {
        const previa = guardada(clave)
        if (previa) return previa
        throw error
      }
    },
    staleTime: 1000 * 60 * 60 * 12,
    retry: 1,
  })
}
