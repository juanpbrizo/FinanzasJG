import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { estadoDeuda, fondosSinDeuda, totalDeudas } from '@finanzasjg/core/deudas/calcular'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { formatEnMoneda, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { useIdentidadFondo } from '../lib/identidad'
import { useColores } from '../lib/tema'
import {
  BarraConsumo,
  Boton,
  Cargando,
  IconoTile,
  Monto,
  Tarjeta,
  TarjetaDestacada,
  Texto,
  Vacio,
} from './ui'

/** Deudas: cuánto se debe y cuánto se pagó de cada una. */
export function MisDeudas() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { data: deudas, isLoading, error, refetch, isRefetching } = useDeudas()
  const { data: plantilla } = useFondosPlantilla()

  if (isLoading) return <Cargando />
  if (error) return <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>

  const lista = deudas ?? []
  const total = totalDeudas(lista)

  return (
    <ScrollView
      contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      {fondosSinDeuda(plantilla, deudas).map((f) => (
        <Tarjeta key={f.id}>
          <Texto>
            Tenés el fondo de deuda «{f.nombre}». Decí cuánto debés para que baje con cada pago.
          </Texto>
          <Boton
            titulo="Cargar cuánto debo"
            variante="suave"
            compacto
            onPress={() => router.push({ pathname: '/deuda/editar', params: { fondo: f.id } })}
          />
        </Tarjeta>
      ))}
      {lista.length === 0 ? (
        <Vacio
          icono="receipt-outline"
          titulo="¿Debés plata?"
          detalle="Cargá un préstamo o lo que te prestaron, en pesos o en dólares. Cada pago baja la deuda y se descuenta del mes. Las cuotas de tus tarjetas ya están en Tarjetas."
          accion="Cargar una deuda"
          onAccion={() => router.push('/deuda/editar')}
        />
      ) : (
        <>
          <TarjetaDestacada>
            <View style={{ gap: 4 }}>
              <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
                Debés en pesos
              </Texto>
              <Monto
                texto={formatCurrency(total.ARS)}
                tamano={34}
                color={c.sobreDestacado}
                colorDecimales={c.sobreDestacadoSuave}
              />
              {total.USD > 0 && (
                <Texto variante="chico" style={{ color: c.sobreDestacadoSuave, fontWeight: '700' }}>
                  y {formatUsd(total.USD)} en dólares
                </Texto>
              )}
            </View>
          </TarjetaDestacada>
          {lista.map((d) => {
            const { porcentaje, saldada, detalle } = estadoDeuda(d)
            return (
              <Pressable
                key={d.id}
                accessibilityRole="button"
                accessibilityHint="Pagar o ver los movimientos"
                onPress={() => router.push({ pathname: '/deuda/[id]', params: { id: d.id } })}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <Tarjeta>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <IconoTile identidad={identidad(d.nombre)} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Texto variante="subtitulo" numberOfLines={1}>
                        {d.nombre}
                      </Texto>
                      <Texto variante="chico" tenue numberOfLines={1}>
                        Debés {formatEnMoneda(d.moneda, d.saldo)}
                      </Texto>
                    </View>
                    <Texto style={{ fontWeight: '800', color: saldada ? c.okTexto : c.texto }}>
                      {Math.floor(porcentaje)} %
                    </Texto>
                  </View>
                  <BarraConsumo porcentaje={porcentaje} nivel="ok" />
                  <Texto variante="chico" tenue>
                    {detalle}
                  </Texto>
                </Tarjeta>
              </Pressable>
            )
          })}
        </>
      )}
    </ScrollView>
  )
}
