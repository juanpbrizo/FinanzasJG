import { RefreshControl, ScrollView, View } from 'react-native'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { useResumenTarjetas, useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { BarraConsumo, Cargando, Pantalla, Tarjeta, Texto } from '../../componentes/ui'
import { useColores } from '../../lib/tema'

export default function PantallaTarjetas() {
  const c = useColores()
  const { data: tarjetas, isLoading, error, refetch, isRefetching } = useTarjetas()
  const { data: resumen } = useResumenTarjetas()

  return (
    <Pantalla>
      <Texto variante="titulo" style={{ paddingVertical: 12 }}>
        Tarjetas
      </Texto>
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
          {(tarjetas ?? []).map((t) => {
            const r = resumen?.[t.id]
            const limite = r?.limite_total ?? Number(t.limite_total)
            const comprometido = r?.comprometido ?? 0
            const porcentaje = limite > 0 ? (comprometido / limite) * 100 : 0
            const nivel = porcentaje > 100 ? 'excedido' : porcentaje >= 80 ? 'alerta' : 'ok'
            return (
              <Tarjeta key={t.id}>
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
                <Texto variante="chico" tenue>
                  Cierra el {t.dia_cierre} · vence el {t.dia_vencimiento}
                  {t.activa ? '' : ' · inactiva'}
                </Texto>
              </Tarjeta>
            )
          })}
        </ScrollView>
      )}
    </Pantalla>
  )
}
