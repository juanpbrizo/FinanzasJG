import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import { estadoFrasco, totalEnFrascos } from '@finanzasjg/core/frascos/calcular'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { formatEnMoneda, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { useIdentidadFondo } from '../lib/identidad'
import { useColores } from '../lib/tema'
import { AportesPendientes, AvisoConvertir } from './AvisosAhorro'
import {
  BarraConsumo,
  Cargando,
  IconoTile,
  Monto,
  Tarjeta,
  TarjetaDestacada,
  Texto,
  Vacio,
} from './ui'

/** Ahorro: los frascos con lo que tienen y cuánto les falta. */
export function MisFrascos() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { data: frascos, isLoading, error, refetch, isRefetching } = useFrascos()
  const periodo = periodoActual()
  const { data: periodoData } = usePeriodo(periodo)

  if (isLoading) return <Cargando />
  if (error) return <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>

  const lista = frascos ?? []
  const total = totalEnFrascos(lista)
  const hoy = hoyLocal()

  return (
    <ScrollView
      contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      <AvisoConvertir />
      {periodoData && periodoData.estado !== 'cerrado' && (
        <AportesPendientes periodo={periodo} periodoId={periodoData.id} />
      )}
      {lista.length === 0 ? (
        <Vacio
          icono="leaf-outline"
          titulo="¿Para qué querés juntar?"
          detalle="Creá un frasco para cada cosa, por ejemplo una mudanza o un teléfono, con un tope. Lo que guardás deja de estar disponible, y si lo necesitás lo sacás."
          accion="Crear un frasco"
          onAccion={() => router.push('/frasco/editar')}
        />
      ) : (
        <>
          <TarjetaDestacada>
            <View style={{ gap: 4 }}>
              <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
                Ahorrado en pesos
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
            <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
              Esta plata está en alguna de tus cuentas: no la sumes a esos saldos.
            </Texto>
          </TarjetaDestacada>
          {lista.map((f) => {
            const { porcentaje, lleno, detalle } = estadoFrasco(f, hoy)
            return (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityHint="Guardar, sacar o ver los movimientos"
                onPress={() => router.push({ pathname: '/frasco/[id]', params: { id: f.id } })}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <Tarjeta>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <IconoTile identidad={identidad(f.nombre)} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Texto variante="subtitulo" numberOfLines={1}>
                        {f.nombre}
                      </Texto>
                      <Texto variante="chico" tenue numberOfLines={1}>
                        {formatEnMoneda(f.moneda, f.saldo)}
                        {f.tope !== null ? ` de ${formatEnMoneda(f.moneda, f.tope)}` : ''}
                      </Texto>
                    </View>
                    {porcentaje !== null && (
                      <Texto style={{ fontWeight: '800', color: lleno ? c.okTexto : c.texto }}>
                        {Math.round(porcentaje)} %
                      </Texto>
                    )}
                  </View>
                  {porcentaje !== null && <BarraConsumo porcentaje={porcentaje} nivel="ok" />}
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
