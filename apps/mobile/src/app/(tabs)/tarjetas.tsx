import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import { resumenPendiente } from '@finanzasjg/core/tarjetas/resumenMes'
import {
  useResumenesAPagar,
  useResumenTarjetas,
  useTarjetas,
} from '@finanzasjg/core/tarjetas/hooks'
import { BarraConsumo, Boton, Cargando, Pantalla, Tarjeta, Texto } from '../../componentes/ui'
import { useColores } from '../../lib/tema'

export default function PantallaTarjetas() {
  const c = useColores()
  const { data: tarjetas, isLoading, error, refetch, isRefetching } = useTarjetas()
  const { data: resumen } = useResumenTarjetas()
  const { data: aPagar } = useResumenesAPagar()

  return (
    <Pantalla>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingVertical: 12,
        }}
      >
        <Texto variante="titulo">Tarjetas</Texto>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/tarjeta/editar')}
        >
          <Texto style={{ fontWeight: '600' }}>+ Tarjeta</Texto>
        </Pressable>
      </View>
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
        >
          {!tarjetas?.length && <Texto tenue>Todavía no cargaste tarjetas.</Texto>}
          {!!tarjetas?.length && (
            <Boton titulo="Nueva compra en cuotas" onPress={() => router.push('/compra/nueva')} />
          )}
          <Boton titulo="Suscripciones" secundario onPress={() => router.push('/suscripciones')} />
          {(tarjetas ?? []).map((t) => {
            const r = resumen?.[t.id]
            const limite = r?.limite_total ?? Number(t.limite_total)
            const comprometido = r?.comprometido ?? 0
            const porcentaje = limite > 0 ? (comprometido / limite) * 100 : 0
            const nivel = porcentaje > 100 ? 'excedido' : porcentaje >= 80 ? 'alerta' : 'ok'
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityHint="Ver las compras en cuotas"
                onPress={() => router.push({ pathname: '/tarjeta/[id]', params: { id: t.id } })}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <Tarjeta>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Texto variante="subtitulo">{t.nombre}</Texto>
                    <Texto tenue>{[t.marca, t.entidad].filter(Boolean).join(' · ')}</Texto>
                  </View>
                  <BarraConsumo porcentaje={porcentaje} nivel={nivel} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Texto variante="chico" tenue>
                      Comprometido {formatCurrency(comprometido)}
                    </Texto>
                    <Texto variante="chico" tenue>
                      Disponible {formatCurrency(r?.disponible ?? limite)}
                    </Texto>
                  </View>
                  {(() => {
                    const r = aPagar?.find((x) => x.tarjeta.id === t.id)
                    const proximo = r ? resumenPendiente(r) : null
                    return proximo ? (
                      <Texto variante="chico">
                        A pagar el {formatDate(proximo.vencimiento)}:{' '}
                        {formatCurrency(proximo.total)}
                      </Texto>
                    ) : null
                  })()}
                  <Texto variante="chico" tenue>
                    Cierra el {t.dia_cierre} · vence el {t.dia_vencimiento}
                    {t.activa ? '' : ' · inactiva'}
                  </Texto>
                </Tarjeta>
              </Pressable>
            )
          })}
        </ScrollView>
      )}
    </Pantalla>
  )
}
