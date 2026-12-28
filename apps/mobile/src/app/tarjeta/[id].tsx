import { Pressable, ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import {
  useEstadoComprasCuotas,
  useResumenesAPagar,
  useResumenTarjetas,
  useTarjetas,
} from '@finanzasjg/core/tarjetas/hooks'
import { ResumenAPagar } from '../../componentes/ResumenAPagar'
import { BarraConsumo, Boton, Cargando, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { useColores } from '../../lib/tema'

/** Una tarjeta: su consumo y las compras en cuotas con lo que falta pagar. */
export default function PantallaTarjeta() {
  const c = useColores()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: tarjetas, isLoading } = useTarjetas()
  const { data: resumen } = useResumenTarjetas()
  const { data: compras, isLoading: cargandoCompras } = useEstadoComprasCuotas(id)
  const { data: resumenes } = useResumenesAPagar()
  const aPagar = resumenes?.find((r) => r.tarjeta.id === id)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const tarjeta = tarjetas?.find((t) => t.id === id)
  if (!tarjeta)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró la tarjeta.
      </Texto>
    )

  const r = resumen?.[tarjeta.id]
  const limite = r?.limite_total ?? Number(tarjeta.limite_total)
  const comprometido = r?.comprometido ?? 0
  const porcentaje = limite > 0 ? (comprometido / limite) * 100 : 0
  const nivel = porcentaje > 100 ? 'excedido' : porcentaje >= 80 ? 'alerta' : 'ok'
  const pendientes = (compras ?? []).filter((x) => x.cuotas_pendientes > 0)
  const terminadas = (compras ?? []).filter((x) => x.cuotas_pendientes <= 0)

  const fila = (compra: NonNullable<typeof compras>[number]) => (
    <Pressable
      key={compra.compra_cuota_id}
      accessibilityRole="button"
      accessibilityHint="Ver y ajustar las cuotas"
      onPress={() =>
        router.push({ pathname: '/compra/[id]', params: { id: compra.compra_cuota_id } })
      }
      style={({ pressed }) => ({ paddingVertical: 10, gap: 6, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Texto style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
          {compra.descripcion}
        </Texto>
        <Texto>{formatCurrency(compra.monto_pactado_original)}</Texto>
      </View>
      <BarraConsumo
        porcentaje={(compra.cuotas_pagadas / Math.max(1, compra.cuotas_totales)) * 100}
        nivel="ok"
        alto={6}
      />
      <Texto variante="chico" tenue>
        {compra.cuotas_pagadas}/{compra.cuotas_totales} pagadas · falta{' '}
        {formatCurrency(compra.saldo_pendiente)}
      </Texto>
    </Pressable>
  )

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: tarjeta.nombre }} />
      <Tarjeta>
        <BarraConsumo porcentaje={porcentaje} nivel={nivel} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto tenue>Comprometido</Texto>
          <Texto style={{ fontWeight: '600' }}>{formatCurrency(comprometido)}</Texto>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto tenue>Disponible</Texto>
          <Texto style={{ fontWeight: '600' }}>{formatCurrency(r?.disponible ?? limite)}</Texto>
        </View>
        <Texto variante="chico" tenue>
          Límite {formatCurrency(limite)} · cierra el {tarjeta.dia_cierre} · vence el{' '}
          {tarjeta.dia_vencimiento}
        </Texto>
      </Tarjeta>

      {aPagar?.proximo && <ResumenAPagar resumen={aPagar.proximo} titulo="Próximo resumen" />}
      {aPagar?.siguiente && <ResumenAPagar resumen={aPagar.siguiente} titulo="Siguiente" />}

      <Boton
        titulo="Nueva compra en cuotas"
        icono="add"
        onPress={() => router.push({ pathname: '/compra/nueva', params: { tarjeta: tarjeta.id } })}
      />

      <Tarjeta>
        <Texto variante="subtitulo">Compras en curso</Texto>
        {cargandoCompras && <Cargando />}
        {!cargandoCompras && !pendientes.length && (
          <Texto variante="chico" tenue>
            No hay cuotas pendientes en esta tarjeta.
          </Texto>
        )}
        {pendientes.map(fila)}
      </Tarjeta>
      {terminadas.length > 0 && (
        <Tarjeta>
          <Texto variante="subtitulo">Terminadas</Texto>
          {terminadas.map(fila)}
        </Tarjeta>
      )}
      <Boton
        titulo="Editar tarjeta"
        secundario
        onPress={() => router.push({ pathname: '/tarjeta/editar', params: { id: tarjeta.id } })}
      />
    </ScrollView>
  )
}
