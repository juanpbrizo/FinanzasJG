import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import type { CargoCredito, ResumenTarjetaMes } from '@finanzasjg/core/tarjetas/resumenMes'
import { useMarcarResumenPagado } from '@finanzasjg/core/tarjetas/hooks'
import { fechaCorta } from '../lib/fechas'
import { useColores } from '../lib/tema'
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
  const colores = useColores()
  const marcar = useMarcarResumenPagado()
  return (
    <Tarjeta>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        onPress={() => setAbierto((a) => !a)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <View style={{ flex: 1 }}>
          <Texto variante="chico" tenue>
            {titulo} · {formatMonthLabel(resumen.periodoPago)}
          </Texto>
          <Texto style={{ fontWeight: '700' }}>Vence el {fechaCorta(resumen.vencimiento)}</Texto>
          <Texto variante="chico" tenue>
            {resumen.cargos.length} {resumen.cargos.length === 1 ? 'cargo' : 'cargos'}
          </Texto>
        </View>
        <Texto
          variante="subtitulo"
          tenue={resumen.pagado}
          style={resumen.pagado ? { textDecorationLine: 'line-through' } : undefined}
        >
          {formatCurrency(resumen.total)}
        </Texto>
        <Ionicons
          name={abierto ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colores.textoTenue}
        />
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
        variante={resumen.pagado ? 'secundario' : 'suave'}
        icono={resumen.pagado ? 'arrow-undo-outline' : 'checkmark-circle-outline'}
        compacto
        desactivado={marcar.isPending}
        titulo={resumen.pagado ? 'Pagado · deshacer' : 'Marcar como pagado'}
        onPress={() =>
          marcar.mutate({
            tarjetaId: resumen.tarjeta.id,
            periodoPago: resumen.periodoPago,
            pagado: !resumen.pagado,
          })
        }
      />
      {marcar.error ? <Texto variante="chico">{marcar.error.message}</Texto> : null}
    </Tarjeta>
  )
}
