import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { totalesPorMoneda } from '@finanzasjg/core/cuentas/conciliar'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { Boton, Cargando, Pantalla, Tarjeta, Texto } from '../../componentes/ui'
import { enMoneda, nombreTipoCuenta } from '../../lib/cuentas'
import { useColores } from '../../lib/tema'

/** F2: cuentas y billeteras con su saldo real. */
export default function PantallaCuentas() {
  const c = useColores()
  const { data: cuentas, isLoading, error, refetch, isRefetching } = useSaldosCuentas()
  const totales = totalesPorMoneda(cuentas ?? [])
  const hayDolares = (cuentas ?? []).some((x) => x.moneda === 'USD')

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
        <Texto variante="titulo">Cuentas</Texto>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/cuenta/editar')}
        >
          <Texto style={{ fontWeight: '600' }}>+ Cuenta</Texto>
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
          {!cuentas?.length ? (
            <Tarjeta>
              <Texto>
                Cargá dónde tenés la plata (banco, Mercado Pago, efectivo) con su saldo de hoy.
              </Texto>
              <Texto tenue>
                Después, al cargar un gasto o un ingreso, elegí la cuenta y el saldo se actualiza
                solo.
              </Texto>
            </Tarjeta>
          ) : (
            <>
              <View
                style={{
                  backgroundColor: c.primario,
                  borderRadius: 12,
                  padding: 16,
                  flexDirection: 'row',
                  gap: 24,
                }}
              >
                <View>
                  <Texto variante="chico" style={{ color: c.sobrePrimario, opacity: 0.8 }}>
                    En pesos
                  </Texto>
                  <Texto variante="subtitulo" style={{ color: c.sobrePrimario }}>
                    {formatCurrency(totales.ARS)}
                  </Texto>
                </View>
                {hayDolares && (
                  <View>
                    <Texto variante="chico" style={{ color: c.sobrePrimario, opacity: 0.8 }}>
                      En dólares
                    </Texto>
                    <Texto variante="subtitulo" style={{ color: c.sobrePrimario }}>
                      {formatUsd(totales.USD)}
                    </Texto>
                  </View>
                )}
              </View>
              <Boton titulo="Mover plata" secundario onPress={() => router.push('/mover-plata')} />
              {cuentas.map((cta) => (
                <Pressable
                  key={cta.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/cuenta/[id]', params: { id: cta.id } })}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : cta.activa ? 1 : 0.6 })}
                >
                  <Tarjeta>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <View>
                        <Texto variante="subtitulo">{cta.nombre}</Texto>
                        <Texto variante="chico" tenue>
                          {nombreTipoCuenta(cta.tipo)}
                          {cta.activa ? '' : ' · inactiva'}
                        </Texto>
                      </View>
                      <Texto
                        variante="subtitulo"
                        style={cta.saldo < 0 ? { color: c.peligro } : undefined}
                      >
                        {enMoneda(cta.moneda, cta.saldo)}
                      </Texto>
                    </View>
                  </Tarjeta>
                </Pressable>
              ))}
            </>
          )}
        </ScrollView>
      )}
    </Pantalla>
  )
}
