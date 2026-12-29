import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { useInversiones } from '@finanzasjg/core/inversiones/hooks'
import { Chips } from '../componentes/Chips'
import PantallaNuevaCompra from './compra/nueva'
import PantallaPagarDeuda from './deuda/pagar'
import PantallaMoverFrasco from './frasco/mover'
import PantallaGasto from './gasto'
import PantallaIngreso from './ingreso'
import PantallaMoverInversion from './inversion/mover'

type Tipo = 'gasto' | 'ingreso' | 'cuotas' | 'deuda' | 'ahorro' | 'inversion'

const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'gasto', etiqueta: 'Gasto' },
  { valor: 'ingreso', etiqueta: 'Ingreso' },
  { valor: 'cuotas', etiqueta: 'En cuotas' },
  { valor: 'deuda', etiqueta: 'Abonar deuda' },
  { valor: 'ahorro', etiqueta: 'Ahorro' },
  { valor: 'inversion', etiqueta: 'Invertir' },
]

/**
 * Lo que abre el + central: cargar un gasto, un ingreso o una compra en cuotas y,
 * si hay deudas, frascos o inversiones, abonar a una deuda o poner plata en ellos.
 */
export default function PantallaCargar() {
  const params = useLocalSearchParams<{ tipo?: Tipo }>()
  const [tipo, setTipo] = useState<Tipo>(params.tipo ?? 'gasto')
  const { data: frascos } = useFrascos()
  const { data: deudas } = useDeudas()
  const { data: inversiones } = useInversiones()
  const opciones = TIPOS.filter(
    ({ valor }) =>
      (valor !== 'ahorro' || !!frascos?.length) &&
      (valor !== 'inversion' || !!inversiones?.length) &&
      (valor !== 'deuda' || !!deudas?.some((d) => d.saldo > 0)),
  )
  const selector = (
    <Chips
      deslizar
      etiquetaAccesible="Qué querés cargar"
      opciones={opciones}
      valor={tipo}
      onCambio={(v) => setTipo(v as Tipo)}
    />
  )
  if (tipo === 'ingreso') return <PantallaIngreso cabecera={selector} />
  if (tipo === 'cuotas') return <PantallaNuevaCompra cabecera={selector} />
  if (tipo === 'deuda') return <PantallaPagarDeuda cabecera={selector} />
  if (tipo === 'ahorro') return <PantallaMoverFrasco cabecera={selector} />
  if (tipo === 'inversion') return <PantallaMoverInversion cabecera={selector} />
  return <PantallaGasto cabecera={selector} />
}
