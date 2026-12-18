import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatCurrency, formatDate, formatMonthLabel } from '@finanzasjg/core/formatters'
import type { ResumenTarjetaMes } from '@finanzasjg/core/tarjetas/resumenMes'
import { Tarjeta, Texto } from './ui'

const ETIQUETA_TIPO = { cuota: 'cuota', suscripcion: 'suscripción', consumo: 'un pago' }

/** F4: un resumen de tarjeta a pagar, con el detalle desplegable. */
export function ResumenAPagar({ resumen, titulo }: { resumen: ResumenTarjetaMes; titulo: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Tarjeta>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        onPress={() => setAbierto((a) => !a)}
        style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
      >
        <View style={{ flex: 1 }}>
          <Texto variante="chico" tenue>
            {titulo} · {formatMonthLabel(resumen.periodoPago)}
          </Texto>
          <Texto>Vence el {formatDate(resumen.vencimiento)}</Texto>
        </View>
        <Texto variante="subtitulo">{formatCurrency(resumen.total)}</Texto>
      </Pressable>
      {abierto &&
        resumen.cargos.map((c) => (
          <View
            key={c.id}
            style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
          >
            <Texto variante="chico" style={{ flex: 1 }} numberOfLines={1}>
              {c.descripcion}
              {c.cuota ? ` (${c.cuota})` : ''} · {ETIQUETA_TIPO[c.tipo]}
            </Texto>
            <Texto variante="chico">{formatCurrency(c.monto)}</Texto>
          </View>
        ))}
      {!abierto && (
        <Texto variante="chico" tenue>
          {resumen.cargos.length} {resumen.cargos.length === 1 ? 'cargo' : 'cargos'} · tocá para ver
        </Texto>
      )}
    </Tarjeta>
  )
}
