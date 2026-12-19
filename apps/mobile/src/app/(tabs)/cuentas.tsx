import { RefreshControl, ScrollView, View, useColorScheme } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { totalesPorMoneda } from '@finanzasjg/core/cuentas/conciliar'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import {
  Boton,
  BotonPildora,
  Cargando,
  Encabezado,
  FilaLista,
  Monto,
  Pantalla,
  Seccion,
  Separador,
  Tarjeta,
  TarjetaDestacada,
  Texto,
} from '../../componentes/ui'
import { identidadFondo } from '../../lib/identidad'
import { enMoneda, nombreTipoCuenta } from '../../lib/cuentas'
import { useColores } from '../../lib/tema'

/** F2: cuentas y billeteras con su saldo real. */
export default function PantallaCuentas() {
  const c = useColores()
  const oscuro = useColorScheme() === 'dark'
  const { data: cuentas, isLoading, error, refetch, isRefetching } = useSaldosCuentas()
  const totales = totalesPorMoneda(cuentas ?? [])
  const hayDolares = (cuentas ?? []).some((x) => x.moneda === 'USD')

  return (
    <Pantalla>
      <Encabezado
        titulo="Cuentas"
        accion={<BotonPildora titulo="Cuenta" onPress={() => router.push('/cuenta/editar')} />}
      />
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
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
              <TarjetaDestacada>
                <View style={{ gap: 4 }}>
                  <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
                    Tenés en pesos
                  </Texto>
                  <Monto
                    texto={formatCurrency(totales.ARS)}
                    tamano={34}
                    color={c.sobreDestacado}
                    colorDecimales={c.sobreDestacadoSuave}
                  />
                  {hayDolares && (
                    <Texto
                      variante="chico"
                      style={{ color: c.sobreDestacadoSuave, fontWeight: '700' }}
                    >
                      y {formatUsd(totales.USD)} en dólares
                    </Texto>
                  )}
                </View>
              </TarjetaDestacada>
              <Boton
                titulo="Mover plata entre cuentas"
                variante="suave"
                icono="swap-horizontal"
                onPress={() => router.push('/mover-plata')}
              />
              <Seccion titulo="Mis cuentas" />
              <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
                {cuentas.map((cta, i) => (
                  <View key={cta.id}>
                    {i > 0 && <Separador />}
                    <FilaLista
                      identidad={identidadFondo(cta.nombre + cta.tipo, oscuro)}
                      iniciales={cta.nombre.slice(0, 2).toUpperCase()}
                      titulo={cta.nombre}
                      detalle={`${nombreTipoCuenta(cta.tipo)}${cta.activa ? '' : ' · inactiva'}`}
                      monto={enMoneda(cta.moneda, cta.saldo)}
                      colorMonto={cta.saldo < 0 ? c.peligro : undefined}
                      apagada={!cta.activa}
                      onPress={() =>
                        router.push({ pathname: '/cuenta/[id]', params: { id: cta.id } })
                      }
                    />
                  </View>
                ))}
              </Tarjeta>
            </>
          )}
        </ScrollView>
      )}
    </Pantalla>
  )
}
