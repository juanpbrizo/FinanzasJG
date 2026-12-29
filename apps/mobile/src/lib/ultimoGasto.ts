import type { UltimoGasto } from '@finanzasjg/core/ultimoGasto'
import { almacen, CLAVE_ULTIMO_GASTO } from './almacen'

export async function leerUltimoGasto(): Promise<UltimoGasto | null> {
  try {
    const valor = await almacen.getItem(CLAVE_ULTIMO_GASTO)
    return valor ? (JSON.parse(valor) as UltimoGasto) : null
  } catch {
    return null
  }
}

export async function guardarUltimoGasto(ultimo: UltimoGasto) {
  try {
    await almacen.setItem(CLAVE_ULTIMO_GASTO, JSON.stringify(ultimo))
  } catch {
    // No es grave si no se guarda.
  }
}
