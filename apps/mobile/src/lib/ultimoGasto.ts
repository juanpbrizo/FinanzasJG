import AsyncStorage from '@react-native-async-storage/async-storage'
import type { UltimoGasto } from '@finanzasjg/core/ultimoGasto'

const CLAVE = 'finanzasjg:ultimo-gasto'

export async function leerUltimoGasto(): Promise<UltimoGasto | null> {
  try {
    const valor = await AsyncStorage.getItem(CLAVE)
    return valor ? (JSON.parse(valor) as UltimoGasto) : null
  } catch {
    return null
  }
}

export async function guardarUltimoGasto(ultimo: UltimoGasto) {
  try {
    await AsyncStorage.setItem(CLAVE, JSON.stringify(ultimo))
  } catch {
    // No es grave si no se guarda.
  }
}
