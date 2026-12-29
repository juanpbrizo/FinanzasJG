import { ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { detalleMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { useFondosMensuales, usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { gastosDelMes } from '@finanzasjg/core/tags/tags'
import { Cargando, FilaLista, Monto, Separador, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { fechaCercana } from '../lib/fechas'
import { useIdentidadFondo } from '../lib/identidad'
import { useColores } from '../lib/tema'

/** Gastos del mes de un tag; sin `clave`, todos los del mes. */
export default function PantallaTag() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const sinFondos = useSinFondos()
  const params = useLocalSearchParams<{ periodo?: string; clave?: string; nombre?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const gastos = gastosDelMes(fondos, params.clave)
  const total = gastos.reduce((s, g) => s + Number(g.monto), 0)

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: params.nombre ?? 'Gastos del mes' }} />
      <Tarjeta style={{ gap: 4 }}>
        <Texto variante="chico" tenue>
          Gastado en {formatMonthLabel(periodo)}
        </Texto>
        <Monto texto={formatCurrency(total)} tamano={30} />
        <Texto variante="chico" tenue>
          {gastos.length} {gastos.length === 1 ? 'gasto' : 'gastos'}
        </Texto>
      </Tarjeta>
      {gastos.length > 0 && (
        <Tarjeta style={{ paddingVertical: 6, gap: 0 }}>
          {gastos.map((g, i) => (
            <View key={g.id}>
              {i > 0 && <Separador />}
              <FilaLista
                identidad={identidad(g.categoria_nombre)}
                titulo={`${g.descripcion}${g.numero_cuota ? ` (${g.numero_cuota}/${g.total_cuotas})` : ''}`}
                detalle={[
                  fechaCercana(g.fecha_transaccion),
                  // Con el tag en el título, repetirlo en cada fila no suma.
                  params.clave ? (sinFondos ? '' : g.fondo_nombre) : g.categoria_nombre,
                  detalleMoneda(g),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                monto={formatCurrency(g.monto)}
                accessibilityHint="Ver, editar o borrar el gasto"
                onPress={() => router.push({ pathname: '/gasto', params: { periodo, id: g.id } })}
              />
            </View>
          ))}
        </Tarjeta>
      )}
    </ScrollView>
  )
}
