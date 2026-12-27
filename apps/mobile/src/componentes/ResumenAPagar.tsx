import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatDate, formatMonthLabel } from '@finanzasjg/core/formatters'
import type { CargoCredito, ResumenTarjetaMes } from '@finanzasjg/core/tarjetas/resumenMes'
import { useMarcarResumenPagado } from '@finanzasjg/core/tarjetas/hooks'
import { Boton, Tarjeta, Texto } from './ui'

const ETIQUETA_TIPO = { cuota: 'cuota', suscripcion: 'suscripción', consumo: 'un pago' }

/** Abre la pantalla donde se corrige o borra el cargo. */
function abrirCargo(c: CargoCredito) {
  if (c.compraId) router.push({ pathname: '/compra/[id]', params: { id: c.compraId } })
  else if (c.suscripcionId)
    router.push({ pathname: '/suscripcion', params: { id: c.suscripcionId } })
  else router.push({ pathname: '/gasto', params: { periodo: c.periodo, id: c.id } })
}

/** F4: un resumen de tarjeta a pagar, con el detalle desplegable. */
export function ResumenAPagar({ resumen, titulo }: { resumen: ResumenTarjetaMes; titulo: string }) {
  const [abierto, setAbierto] = useState(false)
  const marcar = useMarcarResumenPagado()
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
        <Texto
          variante="subtitulo"
          tenue={resumen.pagado}
          style={resumen.pagado ? { textDecorationLine: 'line-through' } : undefined}
        >
          {formatCurrency(resumen.total)}
        </Texto>
      </Pressable>
      {abierto &&
        resumen.cargos.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityHint="Editar o borrar el cargo"
            onPress={() => abrirCargo(c)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: 12,
              paddingVertical: 6,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Texto variante="chico" style={{ flex: 1 }} numberOfLines={1}>
              {c.descripcion}
              {c.cuota ? ` (${c.cuota})` : ''} · {ETIQUETA_TIPO[c.tipo]}
            </Texto>
            <Texto variante="chico">{formatCurrency(c.monto)}</Texto>
          </Pressable>
        ))}
      <Boton
        secundario
        desactivado={marcar.isPending}
        titulo={resumen.pagado ? '✓ Pagado (tocá para desmarcar)' : 'Marcar como pagado'}
        onPress={() =>
          marcar.mutate({
            tarjetaId: resumen.tarjeta.id,
            periodoPago: resumen.periodoPago,
            pagado: !resumen.pagado,
          })
        }
      />
      {marcar.error ? <Texto variante="chico">{marcar.error.message}</Texto> : null}
      {!abierto && (
        <Texto variante="chico" tenue>
          {resumen.cargos.length} {resumen.cargos.length === 1 ? 'cargo' : 'cargos'} · tocá para ver
        </Texto>
      )}
    </Tarjeta>
  )
}
