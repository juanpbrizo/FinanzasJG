import type { Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { CampoMonto } from './Formulario'
import { Segmentado } from './Segmentado'
import { Campo } from './ui'

export interface DebeHoy {
  moneda: Moneda
  /** Como se escribió. */
  monto: string
}

/** Cuánto se debe y en qué moneda. */
export function CamposDeuda({
  valor,
  onCambio,
}: {
  valor: DebeHoy
  onCambio: (valor: DebeHoy) => void
}) {
  return (
    <>
      <Campo etiqueta="Moneda de la deuda">
        <Segmentado
          etiquetaAccesible="Moneda de la deuda"
          opciones={[
            { valor: 'ARS', etiqueta: 'Pesos' },
            { valor: 'USD', etiqueta: 'Dólares' },
          ]}
          valor={valor.moneda}
          onCambio={(moneda) => onCambio({ ...valor, moneda })}
        />
      </Campo>
      <CampoMonto
        etiqueta={valor.moneda === 'USD' ? 'Cuánto debés hoy, en dólares' : 'Cuánto debés hoy'}
        value={valor.monto}
        onChangeText={(monto) => onCambio({ ...valor, monto })}
        placeholder="0"
      />
    </>
  )
}
