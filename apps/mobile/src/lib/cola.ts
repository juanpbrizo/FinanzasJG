import type { DatosGasto } from '@finanzasjg/core/presupuesto/api'

/** Donde se guardan los gastos pendientes en el telefono. */
export const CLAVE_PENDIENTES = 'finanzasjg:gastos-pendientes'

/** Gasto cargado sin conexion, esperando para subirse. */
export interface GastoPendiente {
  idLocal: string
  datos: DatosGasto
  /** Para mostrarlo en la lista sin tener que buscar el fondo. */
  etiqueta: string
  creadoEn: string
  /** Si Supabase lo rechazo (no por falta de red), el motivo. Ya no se reintenta. */
  error?: string
}

/**
 * Un error es "de red" si el pedido ni siquiera llego a Supabase:
 * en ese caso conviene guardar el gasto y reintentar despues.
 */
export function esErrorDeRed(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { name?: string; message?: string; status?: number }
  if (e.name === 'AuthRetryableFetchError') return true
  const mensaje = (e.message ?? '').toLowerCase()
  return (
    mensaje.includes('network request failed') ||
    mensaje.includes('failed to fetch') ||
    mensaje.includes('network error') ||
    mensaje.includes('fetch failed') ||
    mensaje.includes('timeout')
  )
}

export function nuevoPendiente(
  datos: DatosGasto,
  etiqueta: string,
  ahora = new Date(),
): GastoPendiente {
  return {
    idLocal: `${ahora.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    datos,
    etiqueta,
    creadoEn: ahora.toISOString(),
  }
}

/**
 * Sube los pendientes en orden. Se corta en el primer error de red (sigue sin
 * conexion); un rechazo de Supabase (por ejemplo, mes cerrado) queda marcado
 * con su error y no se vuelve a intentar.
 */
export async function procesarCola(
  cola: GastoPendiente[],
  enviar: (datos: DatosGasto) => Promise<unknown>,
): Promise<{ restantes: GastoPendiente[]; enviados: number }> {
  const restantes: GastoPendiente[] = []
  let enviados = 0
  let sinRed = false

  for (const item of cola) {
    if (sinRed || item.error) {
      restantes.push(item)
      continue
    }
    try {
      await enviar(item.datos)
      enviados += 1
    } catch (error) {
      if (esErrorDeRed(error)) {
        sinRed = true
        restantes.push(item)
      } else {
        restantes.push({ ...item, error: (error as Error)?.message ?? 'Rechazado' })
      }
    }
  }
  return { restantes, enviados }
}
