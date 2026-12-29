import { View } from 'react-native'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { cuentasDelMes, type ResumenMes } from '@finanzasjg/core/presupuesto/cuentasDelMes'
import { sinCentavos } from '../lib/plata'
import { useColores } from '../lib/tema'
import { BarraConsumo, Monto, TarjetaDestacada, Texto } from './ui'

function Renglon({
  etiqueta,
  valor,
  resta,
  fuerte,
}: {
  etiqueta: string
  valor: number
  resta?: boolean
  fuerte?: boolean
}) {
  const c = useColores()
  const color = fuerte ? c.sobreDestacado : c.sobreDestacadoSuave
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Texto style={{ color, flexShrink: 1, fontWeight: fuerte ? '800' : '500' }}>{etiqueta}</Texto>
      <Texto numberOfLines={1} style={{ color, flexShrink: 0, fontWeight: fuerte ? '800' : '700' }}>
        {resta ? '− ' : ''}
        {sinCentavos(valor)}
      </Texto>
    </View>
  )
}

/** Sin fondos: un solo número, la plata que queda, y de dónde sale. */
function ResumenSinFondos({
  resumen,
  cerrado,
}: {
  resumen: ResumenMes | null | undefined
  cerrado: boolean
}) {
  const c = useColores()
  const m = cuentasDelMes(resumen)
  const falta = m.sinAsignar < 0
  return (
    <TarjetaDestacada>
      <View style={{ gap: 4 }}>
        <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
          {falta ? 'Te pasaste por' : cerrado ? 'Mes cerrado · te quedó' : 'Plata disponible'}
        </Texto>
        <Monto
          texto={formatCurrency(Math.abs(m.sinAsignar))}
          tamano={36}
          color={c.sobreDestacado}
          colorDecimales={c.sobreDestacadoSuave}
        />
      </View>
      <View style={{ gap: 8 }}>
        <Renglon etiqueta="Ingresos" valor={m.ingresos} />
        {m.arrastre > 0 && (
          <Renglon etiqueta={`Te quedó de ${m.origenArrastre}`} valor={m.arrastre} />
        )}
        {m.apartado < 0 && <Renglon etiqueta="Sacaste de lo guardado" valor={-m.apartado} />}
        <Renglon etiqueta="Gastado" valor={m.gastado} resta />
        {m.apartado > 0 && <Renglon etiqueta="Guardaste o invertiste" valor={m.apartado} resta />}
        {m.pagadoDeudas > 0 && (
          <Renglon etiqueta="Pagaste de deudas" valor={m.pagadoDeudas} resta />
        )}
        {m.guardadoEnFondos > 0 && (
          <Renglon etiqueta="En fondos de ahorro o inversión" valor={m.guardadoEnFondos} resta />
        )}
      </View>
    </TarjetaDestacada>
  )
}

/** Cuánta plata hay en el mes, cuánta está en los fondos y cuánta queda libre. */
export function ResumenDelMes({
  resumen,
  cerrado,
  dias,
}: {
  resumen: ResumenMes | null | undefined
  cerrado: boolean
  dias: number | null
}) {
  const c = useColores()
  const m = cuentasDelMes(resumen)
  if (m.sinFondos) return <ResumenSinFondos resumen={resumen} cerrado={cerrado} />
  const pct = m.enFondos > 0 ? (m.gastado / m.enFondos) * 100 : 0
  const linea = <View style={{ height: 1, backgroundColor: c.pistaDestacado }} />

  return (
    <TarjetaDestacada>
      <View style={{ gap: 4 }}>
        <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
          {cerrado ? 'Mes cerrado · dinero del mes' : 'Dinero disponible del mes'}
        </Texto>
        <Monto
          texto={formatCurrency(m.disponible)}
          tamano={36}
          color={c.sobreDestacado}
          colorDecimales={c.sobreDestacadoSuave}
        />
      </View>

      <View style={{ gap: 8 }}>
        <Renglon etiqueta="Ingresos" valor={m.ingresos} />
        {m.arrastre > 0 && (
          <Renglon etiqueta={`Te quedó de ${m.origenArrastre}`} valor={m.arrastre} />
        )}
        {m.apartado > 0 && <Renglon etiqueta="Guardaste o invertiste" valor={m.apartado} resta />}
        {m.apartado < 0 && (
          <Renglon etiqueta="Sacaste de ahorros o inversiones" valor={-m.apartado} />
        )}
        {m.pagadoDeudas > 0 && (
          <Renglon etiqueta="Pagaste de deudas" valor={m.pagadoDeudas} resta />
        )}
        <Renglon etiqueta="Repartido en fondos" valor={m.enFondos} resta />
        {linea}
        <Renglon
          etiqueta={m.sinAsignar < 0 ? 'Repartiste de más' : 'Sin asignar'}
          valor={Math.abs(m.sinAsignar)}
          fuerte
        />
      </View>

      <View style={{ gap: 8 }}>
        <BarraConsumo
          porcentaje={pct}
          nivel={pct > 100 ? 'excedido' : pct >= 80 ? 'alerta' : 'ok'}
          alto={10}
          pista={c.pistaDestacado}
        />
        <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
          Gastaste {sinCentavos(m.gastado)} de los fondos.{' '}
          {m.quedaGastar < 0
            ? `Te pasaste por ${sinCentavos(-m.quedaGastar)}`
            : `${cerrado ? 'Sobraron' : 'Quedan'} ${sinCentavos(m.quedaGastar)}`}
          {dias !== null && !cerrado ? ` · ${dias} ${dias === 1 ? 'día' : 'días'} al cierre` : ''}
        </Texto>
      </View>
    </TarjetaDestacada>
  )
}
