import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { useInversiones } from '@finanzasjg/core/inversiones/hooks'
import { Chips } from '../componentes/Chips'
import PantallaNuevaCompra from './compra/nueva'
import PantallaMoverFrasco from './frasco/mover'
import PantallaGasto from './gasto'
import PantallaIngreso from './ingreso'
import PantallaMoverInversion from './inversion/mover'

type Tipo = 'gasto' | 'ingreso' | 'cuotas' | 'ahorro' | 'inversion'

const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'gasto', etiqueta: 'Gasto' },
  { valor: 'ingreso', etiqueta: 'Ingreso' },
  { valor: 'cuotas', etiqueta: 'En cuotas' },
  { valor: 'ahorro', etiqueta: 'Ahorro' },
  { valor: 'inversion', etiqueta: 'Invertir' },
]

/**
 * Lo que abre el + central: cargar un gasto, un ingreso, una compra en cuotas
 * o, si hay frascos o inversiones, poner plata en ellos.
 */
export default function PantallaCargar() {
  const params = useLocalSearchParams<{ tipo?: Tipo }>()
  const [tipo, setTipo] = useState<Tipo>(params.tipo ?? 'gasto')
  const { data: frascos } = useFrascos()
  const { data: inversiones } = useInversiones()
  const hay = { ahorro: !!frascos?.length, inversion: !!inversiones?.length }
  const selector = (
    <Chips
      deslizar
      etiquetaAccesible="Qué querés cargar"
      opciones={TIPOS.filter(({ valor: v }) =>
        v === 'ahorro' || v === 'inversion' ? hay[v] : true,
      )}
      valor={tipo}
      onCambio={(v) => setTipo(v as Tipo)}
    />
  )
  if (tipo === 'ingreso') return <PantallaIngreso cabecera={selector} />
  if (tipo === 'cuotas') return <PantallaNuevaCompra cabecera={selector} />
  if (tipo === 'ahorro') return <PantallaMoverFrasco cabecera={selector} />
  if (tipo === 'inversion') return <PantallaMoverInversion cabecera={selector} />
  return <PantallaGasto cabecera={selector} />
}
