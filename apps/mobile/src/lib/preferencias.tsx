import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'

export interface Preferencias {
  /** N1: notificar cuando un fondo llega al 80 % o se pasa. */
  avisosPresupuesto: boolean
  /** N1 + F4: avisar dos dias antes del vencimiento de cada tarjeta. */
  avisosVencimientos: boolean
  /** N2: pedir huella / Face ID al abrir la app. */
  bloqueo: boolean
}

const CLAVE = 'finanzasjg:preferencias'
const POR_DEFECTO: Preferencias = {
  avisosPresupuesto: true,
  avisosVencimientos: true,
  bloqueo: false,
}

export async function leerPreferencias(): Promise<Preferencias> {
  try {
    const valor = await AsyncStorage.getItem(CLAVE)
    return { ...POR_DEFECTO, ...(valor ? (JSON.parse(valor) as Partial<Preferencias>) : {}) }
  } catch {
    return POR_DEFECTO
  }
}

export async function guardarPreferencia<K extends keyof Preferencias>(
  clave: K,
  valor: Preferencias[K],
) {
  const actuales = await leerPreferencias()
  await AsyncStorage.setItem(CLAVE, JSON.stringify({ ...actuales, [clave]: valor }))
}

export function usePreferencias() {
  const [preferencias, setPreferencias] = useState<Preferencias | null>(null)

  useEffect(() => {
    leerPreferencias().then(setPreferencias)
  }, [])

  const cambiar = useCallback(
    async <K extends keyof Preferencias>(clave: K, valor: Preferencias[K]) => {
      await guardarPreferencia(clave, valor)
      setPreferencias((p) => (p ? { ...p, [clave]: valor } : p))
    },
    [],
  )

  return { preferencias, cambiar }
}
