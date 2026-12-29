import { router } from 'expo-router'
import { useFondosDeudaPorConvertir } from '@finanzasjg/core/deudas/hooks'
import { AvisoEnlace } from './AvisosAhorro'

/** Invita a pasar los fondos de deuda a la sección Deudas. */
export function AvisoConvertirDeudas() {
  const { data } = useFondosDeudaPorConvertir()
  if (!data?.length) return null
  return (
    <AvisoEnlace
      icono="receipt-outline"
      titulo="Pasá tus fondos de deuda a Deudas"
      detalle="Decí cuánto debés y revisá cómo queda el mes"
      onPress={() => router.push('/convertir-deudas')}
    />
  )
}
