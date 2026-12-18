import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import { useIngresos } from '@finanzasjg/core/presupuesto/hooks'
import { useColores } from '../lib/tema'
import { Tarjeta, Texto } from './ui'

/** Ingresos del mes, con acceso a cargar, editar y borrar. */
export function IngresosDelMes({
  periodo,
  periodoId,
  cerrado,
}: {
  periodo: string
  periodoId: string
  cerrado: boolean
}) {
  const c = useColores()
  const { data: ingresos } = useIngresos(periodoId)

  return (
    <Tarjeta>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Texto variante="subtitulo">Ingresos</Texto>
        {!cerrado && (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push({ pathname: '/ingreso', params: { periodo } })}
          >
            <Texto style={{ color: c.texto, fontWeight: '600' }}>+ Agregar</Texto>
          </Pressable>
        )}
      </View>
      {!ingresos?.length && (
        <Texto variante="chico" tenue>
          Todavía no cargaste ingresos este mes.
        </Texto>
      )}
      {(ingresos ?? []).map((i) => (
        <Pressable
          key={i.id}
          accessibilityRole="button"
          accessibilityHint="Editar o borrar el ingreso"
          onPress={() => router.push({ pathname: '/ingreso', params: { periodo, id: i.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', gap: 12, opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flex: 1 }}>
            <Texto numberOfLines={1}>{i.descripcion}</Texto>
            <Texto variante="chico" tenue>
              {formatDate(i.fecha)}
              {i.es_fijo ? ' · fijo' : ''}
            </Texto>
          </View>
          <Texto>{formatCurrency(i.monto)}</Texto>
        </Pressable>
      ))}
    </Tarjeta>
  )
}
