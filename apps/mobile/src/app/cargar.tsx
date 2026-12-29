import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { Segmentado } from '../componentes/Segmentado'
import PantallaNuevaCompra from './compra/nueva'
import PantallaMoverFrasco from './frasco/mover'
import PantallaGasto from './gasto'
import PantallaIngreso from './ingreso'

type Tipo = 'gasto' | 'ingreso' | 'cuotas' | 'ahorro'

const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'gasto', etiqueta: 'Gasto' },
  { valor: 'ingreso', etiqueta: 'Ingreso' },
  { valor: 'cuotas', etiqueta: 'En cuotas' },
  { valor: 'ahorro', etiqueta: 'Ahorro' },
]

/**
 * Lo que abre el + central: cargar un gasto, un ingreso, una compra en cuotas
 * o, si hay algún frasco, guardar plata en él.
 */
export default function PantallaCargar() {
  const params = useLocalSearchParams<{ tipo?: Tipo }>()
  const [tipo, setTipo] = useState<Tipo>(params.tipo ?? 'gasto')
  const { data: frascos } = useFrascos()
  const selector = (
    <Segmentado
      etiquetaAccesible="Qué querés cargar"
      opciones={frascos?.length ? TIPOS : TIPOS.filter((t) => t.valor !== 'ahorro')}
      valor={tipo}
      onCambio={setTipo}
    />
  )
  if (tipo === 'ingreso') return <PantallaIngreso cabecera={selector} />
  if (tipo === 'cuotas') return <PantallaNuevaCompra cabecera={selector} />
  if (tipo === 'ahorro') return <PantallaMoverFrasco cabecera={selector} />
  return <PantallaGasto cabecera={selector} />
}
