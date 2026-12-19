import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import { resumenPendiente } from '@finanzasjg/core/tarjetas/resumenMes'
import {
  useResumenesAPagar,
  useResumenTarjetas,
  useTarjetas,
} from '@finanzasjg/core/tarjetas/hooks'
import {
  BarraConsumo,
  Boton,
  BotonPildora,
  Cargando,
  Encabezado,
  Monto,
  Pantalla,
  Tarjeta,
  Texto,
} from '../../componentes/ui'
import { useColores } from '../../lib/tema'

export default function PantallaTarjetas() {
  const c = useColores()
  const { data: tarjetas, isLoading, error, refetch, isRefetching } = useTarjetas()
  const { data: resumen } = useResumenTarjetas()
  const { data: aPagar } = useResumenesAPagar()

  return (
    <Pantalla>
      <Encabezado
        titulo="Tarjetas"
        accion={<BotonPildora titulo="Tarjeta" onPress={() => router.push('/tarjeta/editar')} />}
      />
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 16, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
        >
          {!tarjetas?.length && (
            <Tarjeta>
              <Texto tenue>Todavía no cargaste tarjetas.</Texto>
            </Tarjeta>
          )}
          {(tarjetas ?? []).map((t) => {
            const r = resumen?.[t.id]
            const limite = r?.limite_total ?? Number(t.limite_total)
            const comprometido = r?.comprometido ?? 0
            const porcentaje = limite > 0 ? (comprometido / limite) * 100 : 0
            const nivel = porcentaje > 100 ? 'excedido' : porcentaje >= 80 ? 'alerta' : 'ok'
            const resumenTarjeta = aPagar?.find((x) => x.tarjeta.id === t.id)
            const proximo = resumenTarjeta ? resumenPendiente(resumenTarjeta) : null
            return (
              <View key={t.id} style={{ gap: 10, opacity: t.activa ? 1 : 0.6 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tarjeta ${t.nombre}`}
                  accessibilityHint="Ver las compras en cuotas"
                  onPress={() => router.push({ pathname: '/tarjeta/[id]', params: { id: t.id } })}
                  style={({ pressed }) => ({
                    backgroundColor: c.destacado,
                    borderRadius: 24,
                    padding: 20,
                    minHeight: 180,
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  })}
                >
                  {/* Círculos decorativos del diseño. */}
                  <View
                    style={{
                      position: 'absolute',
                      right: -40,
                      top: -40,
                      width: 160,
                      height: 160,
                      borderRadius: 80,
                      backgroundColor: c.primario,
                      opacity: 0.45,
                    }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      right: 30,
                      top: 40,
                      width: 90,
                      height: 90,
                      borderRadius: 45,
                      backgroundColor: c.ok,
                      opacity: 0.3,
                    }}
                  />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Texto style={{ color: c.sobreDestacado, fontWeight: '800', fontSize: 18 }}>
                      {t.nombre}
                    </Texto>
                    <Texto
                      variante="chico"
                      style={{ color: c.sobreDestacadoSuave, fontWeight: '600' }}
                    >
                      {[t.marca, t.entidad].filter(Boolean).join(' · ')}
                    </Texto>
                  </View>
                  <View style={{ gap: 2, marginVertical: 12 }}>
                    <Texto variante="etiqueta" style={{ color: c.acentoDestacado }}>
                      {proximo ? 'A pagar este resumen' : 'Sin resumen pendiente'}
                    </Texto>
                    <Monto
                      texto={formatCurrency(proximo?.total ?? 0)}
                      tamano={30}
                      color={c.sobreDestacado}
                      colorDecimales={c.sobreDestacadoSuave}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Texto
                      variante="chico"
                      style={{ color: c.sobreDestacadoSuave, fontWeight: '600' }}
                    >
                      Cierra el {t.dia_cierre}
                      {t.activa ? '' : ' · inactiva'}
                    </Texto>
                    <Texto variante="chico" style={{ color: '#FCD34D', fontWeight: '800' }}>
                      {proximo
                        ? `Vence ${formatDate(proximo.vencimiento)}`
                        : `Vence el ${t.dia_vencimiento}`}
                    </Texto>
                  </View>
                </Pressable>
                <Tarjeta>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Texto tenue style={{ fontWeight: '700' }}>
                      Disponible
                    </Texto>
                    <Texto style={{ fontWeight: '800' }}>
                      {formatCurrency(r?.disponible ?? limite)}
                    </Texto>
                  </View>
                  <BarraConsumo porcentaje={porcentaje} nivel={nivel} />
                  <Texto variante="chico" tenue>
                    Comprometido {formatCurrency(comprometido)} de {formatCurrency(limite)}
                  </Texto>
                </Tarjeta>
              </View>
            )
          })}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!!tarjetas?.length && (
              <View style={{ flex: 1 }}>
                <Boton
                  titulo="Nueva compra"
                  icono="add"
                  compacto
                  onPress={() => router.push('/compra/nueva')}
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Boton
                titulo="Suscripciones"
                variante="suave"
                icono="repeat"
                compacto
                onPress={() => router.push('/suscripciones')}
              />
            </View>
          </View>
        </ScrollView>
      )}
    </Pantalla>
  )
}
