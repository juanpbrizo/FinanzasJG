import { formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import type { Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { mesesParaElegir } from '@finanzasjg/core/servicios/calcular'
import { Chips } from './Chips'
import { MontoPrincipal } from './Formulario'
import { Segmentado } from './Segmentado'
import { Campo, Texto } from './ui'

/** Cuánto sale un servicio por mes, en pesos o dólares. */
export function MontoServicio({
  monto,
  setMonto,
  moneda,
  setMoneda,
}: {
  monto: string
  setMonto: (monto: string) => void
  moneda: Moneda
  setMoneda: (moneda: Moneda) => void
}) {
  return (
    <>
      <MontoPrincipal
        etiqueta="Monto por mes"
        value={monto}
        onChangeText={setMonto}
        placeholder="0"
        accion={
          <Segmentado
            compacto
            etiquetaAccesible="Moneda"
            opciones={[
              { valor: 'ARS', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
            valor={moneda}
            onCambio={setMoneda}
          />
        }
      />
      {moneda === 'USD' && (
        <Texto variante="chico" tenue>
          Cada mes se pasa a pesos con el dólar oficial. Si pagaste otro valor, corregí el cobro de
          ese mes.
        </Texto>
      )}
    </>
  )
}

/** Desde qué mes vale un monto: este o uno de los que siguen. */
export function SelectorDesde({
  desde,
  onCambio,
  ayuda,
}: {
  desde: string
  onCambio: (desde: string) => void
  ayuda: string
}) {
  return (
    <Campo etiqueta="¿Desde qué mes?">
      <Chips
        deslizar
        etiquetaAccesible="Desde qué mes"
        opciones={mesesParaElegir(periodoActual()).map((mes, i) => ({
          valor: mes,
          etiqueta: i === 0 ? 'Este mes' : formatMonthLabel(mes),
        }))}
        valor={desde}
        onCambio={onCambio}
      />
      <Texto variante="chico" tenue>
        {ayuda}
      </Texto>
    </Campo>
  )
}
