import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatDate, periodoActual } from '@finanzasjg/core/formatters'
import { formatTasa, totalInvertido } from '@finanzasjg/core/inversiones/calcular'
import { useInversiones } from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { useColores } from '../lib/tema'
import { AportesPendientesInversion, AvisoConvertirInversiones } from './AvisosInversiones'
import { Boton, Cargando, IconoTile, Monto, Tarjeta, TarjetaDestacada, Texto, Vacio } from './ui'

/** Inversiones: cuánto hay en cada una y la entrada al simulador. */
export function MisInversiones() {
  const c = useColores()
  const { data: inversiones, isLoading, error, refetch, isRefetching } = useInversiones()
  const periodo = periodoActual()
  const { data: periodoData } = usePeriodo(periodo)

  if (isLoading) return <Cargando />
  if (error) return <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>

  const lista = inversiones ?? []
  const total = totalInvertido(lista)
  const soloDolares = total.ARS === 0 && total.USD > 0

  return (
    <ScrollView
      contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      <AvisoConvertirInversiones />
      {periodoData && periodoData.estado !== 'cerrado' && (
        <AportesPendientesInversion periodo={periodo} periodoId={periodoData.id} />
      )}
      {lista.length === 0 ? (
        <Vacio
          icono="trending-up-outline"
          titulo="¿Cuánto puede crecer tu plata?"
          detalle="Cargá una inversión con la TNA que esperás y mirá la curva hasta 50 años. Cuando ajustes el capital, la app te dice cuánto rindió de verdad."
          accion="Agregar una inversión"
          onAccion={() => router.push('/inversion/editar')}
        />
      ) : (
        <TarjetaDestacada>
          <View style={{ gap: 4 }}>
            <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
              {soloDolares ? 'Invertido en dólares' : 'Invertido en pesos'}
            </Texto>
            <Monto
              texto={soloDolares ? formatUsd(total.USD) : formatCurrency(total.ARS)}
              tamano={34}
              color={c.sobreDestacado}
              colorDecimales={c.sobreDestacadoSuave}
            />
            {total.USD > 0 && !soloDolares && (
              <Texto variante="chico" style={{ color: c.sobreDestacadoSuave, fontWeight: '700' }}>
                y {formatUsd(total.USD)} en dólares
              </Texto>
            )}
          </View>
          <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
            Si también cargaste esta plata como una cuenta, no la sumes dos veces.
          </Texto>
        </TarjetaDestacada>
      )}
      <Boton
        titulo="Simular una inversión"
        variante="suave"
        icono="calculator-outline"
        onPress={() => router.push('/simulador')}
      />
      {lista.map((i) => (
        <Pressable
          key={i.id}
          accessibilityRole="button"
          accessibilityHint="Ver la curva, invertir, ajustar o retirar"
          onPress={() => router.push({ pathname: '/inversion/[id]', params: { id: i.id } })}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <Tarjeta>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconoTile
                identidad={{
                  icono: 'trending-up-outline',
                  color: c.primario,
                  fondo: c.primarioSuave,
                }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Texto variante="subtitulo" numberOfLines={1}>
                  {i.nombre}
                </Texto>
                <Texto variante="chico" tenue numberOfLines={1}>
                  TNA estimada {formatTasa(i.tna)}
                </Texto>
              </View>
              <Monto texto={formatEnMoneda(i.moneda, i.capital)} />
            </View>
            <Texto variante="chico" tenue>
              {i.aporteAutomatico !== null
                ? `Se invierten ${formatEnMoneda(i.moneda, i.aporteAutomatico)} al armar cada mes. `
                : ''}
              {i.fechaAjuste
                ? `Ajustada el ${formatDate(i.fechaAjuste)}.`
                : 'Ajustá el capital para ver cuánto rinde de verdad.'}
            </Texto>
          </Tarjeta>
        </Pressable>
      ))}
    </ScrollView>
  )
}
