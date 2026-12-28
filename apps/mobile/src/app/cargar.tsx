import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { Segmentado } from '../componentes/Segmentado'
import PantallaNuevaCompra from './compra/nueva'
import PantallaGasto from './gasto'
import PantallaIngreso from './ingreso'

type Tipo = 'gasto' | 'ingreso' | 'cuotas'

const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'gasto', etiqueta: 'Gasto' },
  { valor: 'ingreso', etiqueta: 'Ingreso' },
  { valor: 'cuotas', etiqueta: 'En cuotas' },
]

/** Lo que abre el + central: cargar un gasto, un ingreso o una compra en cuotas. */
export default function PantallaCargar() {
  const params = useLocalSearchParams<{ tipo?: Tipo }>()
  const [tipo, setTipo] = useState<Tipo>(params.tipo ?? 'gasto')
  const selector = (
    <Segmentado
      etiquetaAccesible="Qué querés cargar"
      opciones={TIPOS}
      valor={tipo}
      onCambio={setTipo}
    />
  )
  if (tipo === 'ingreso') return <PantallaIngreso cabecera={selector} />
  if (tipo === 'cuotas') return <PantallaNuevaCompra cabecera={selector} />
  return <PantallaGasto cabecera={selector} />
}
