import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { Chips } from '../componentes/Chips'
import PantallaNuevaCompra from './compra/nueva'
import PantallaPagarDeuda from './deuda/pagar'
import PantallaMoverFrasco from './frasco/mover'
import PantallaGasto from './gasto'
import PantallaIngreso from './ingreso'

type Tipo = 'gasto' | 'ingreso' | 'cuotas' | 'deuda' | 'ahorro'

const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'gasto', etiqueta: 'Gasto' },
  { valor: 'ingreso', etiqueta: 'Ingreso' },
  { valor: 'cuotas', etiqueta: 'En cuotas' },
  { valor: 'deuda', etiqueta: 'Pago de deuda' },
  { valor: 'ahorro', etiqueta: 'Ahorro' },
]

/**
 * Lo que abre el + central: cargar un gasto, un ingreso o una compra en cuotas y,
 * si hay deudas o frascos, pagar una deuda o guardar plata en un frasco.
 */
export default function PantallaCargar() {
  const params = useLocalSearchParams<{ tipo?: Tipo }>()
  const [tipo, setTipo] = useState<Tipo>(params.tipo ?? 'gasto')
  const { data: frascos } = useFrascos()
  const { data: deudas } = useDeudas()
  const opciones = TIPOS.filter(
    ({ valor }) =>
      (valor !== 'ahorro' || !!frascos?.length) &&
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
  return <PantallaGasto cabecera={selector} />
}
