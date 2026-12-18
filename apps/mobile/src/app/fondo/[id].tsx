import { detalleMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, formatDate, periodoActual } from '@finanzasjg/core/formatters'
import { estadoFondo } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useActualizarFondoMensual,
  useFondosMensuales,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { CampoTexto, MensajeError, montoParaEditar } from '../../componentes/Formulario'
import { BarraConsumo, Boton, Cargando, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { leerMonto } from '../../lib/monto'
import { useColores } from '../../lib/tema'

/** Detalle de un fondo: presupuesto editable y gastos por categoria. */
export default function PantallaFondo() {
  const c = useColores()
  const params = useLocalSearchParams<{ id: string; periodo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)
  const actualizar = useActualizarFondoMensual()
  const [presupuesto, setPresupuesto] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const fondo = fondos?.find((f) => f.id === params.id)
  if (!fondo)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró el fondo.
      </Texto>
    )

  const e = estadoFondo(fondo)
  const cerrado = periodoData?.estado === 'cerrado'
  const valorCampo = presupuesto ?? montoParaEditar(fondo.monto_presupuestado)
  const cambioPresupuesto =
    presupuesto !== null && leerMonto(presupuesto) !== Number(fondo.monto_presupuestado)

  const guardarPresupuesto = async () => {
    setError(null)
    const valor = leerMonto(valorCampo || '0')
    if (!Number.isFinite(valor) || valor < 0)
      return setError('El presupuesto no puede ser negativo.')
    try {
      await actualizar.mutateAsync({ fondoId: fondo.id, payload: { monto_presupuestado: valor } })
      setPresupuesto(null)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
    >
      <Stack.Screen options={{ title: fondo.nombre }} />
      <Tarjeta>
        <BarraConsumo porcentaje={e.porcentaje} nivel={e.nivel} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto tenue>Gastado</Texto>
          <Texto style={{ fontWeight: '600' }}>{formatCurrency(e.gastado)}</Texto>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto tenue>Quedan</Texto>
          <Texto style={{ fontWeight: '600', color: e.disponible < 0 ? c.peligro : c.texto }}>
            {formatCurrency(e.disponible)}
          </Texto>
        </View>
        <CampoTexto
          etiqueta="Presupuesto del mes"
          value={valorCampo}
          onChangeText={setPresupuesto}
          keyboardType="decimal-pad"
          editable={!cerrado}
        />
        {cambioPresupuesto && (
          <Boton
            titulo={actualizar.isPending ? 'Guardando…' : 'Guardar presupuesto'}
            desactivado={actualizar.isPending}
            onPress={guardarPresupuesto}
          />
        )}
        <MensajeError>{error}</MensajeError>
      </Tarjeta>

      {(fondo.categorias_mensuales ?? []).map((cat) => {
        const movimientos = [...(cat.movimientos ?? [])].sort((a, b) =>
          b.fecha_transaccion.localeCompare(a.fecha_transaccion),
        )
        const total = movimientos.reduce((s, m) => s + Number(m.monto), 0)
        return (
          <Tarjeta key={cat.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texto variante="subtitulo">{cat.nombre}</Texto>
              <Texto tenue>{formatCurrency(total)}</Texto>
            </View>
            {movimientos.length === 0 && (
              <Texto variante="chico" tenue>
                Sin gastos este mes.
              </Texto>
            )}
            {movimientos.map((m) => (
              <Pressable
                key={m.id}
                accessibilityRole="button"
                accessibilityHint="Editar o borrar el gasto"
                onPress={() => router.push({ pathname: '/gasto', params: { periodo, id: m.id } })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  gap: 12,
                  paddingVertical: 6,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View style={{ flex: 1 }}>
                  <Texto numberOfLines={1}>
                    {m.descripcion}
                    {m.numero_cuota ? ` (${m.numero_cuota}/${m.total_cuotas})` : ''}
                  </Texto>
                  <Texto variante="chico" tenue>
                    {formatDate(m.fecha_transaccion)}
                    {detalleMoneda(m) ? ` · ${detalleMoneda(m)}` : ''}
                  </Texto>
                </View>
                <Texto>{formatCurrency(m.monto)}</Texto>
              </Pressable>
            ))}
          </Tarjeta>
        )
      })}
    </ScrollView>
  )
}
