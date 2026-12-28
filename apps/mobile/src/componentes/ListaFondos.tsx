import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { estadoFondo } from '@finanzasjg/core/presupuesto/estadoFondo'
import type { useFondosMensuales } from '@finanzasjg/core/presupuesto/hooks'
import { useIdentidadFondo } from '../lib/identidad'
import { sinCentavos } from '../lib/plata'
import { useColores } from '../lib/tema'
import { BarraConsumo, FilaAccion, IconoTile, Separador, Tarjeta, Texto, colorNivel } from './ui'

type Fondos = NonNullable<ReturnType<typeof useFondosMensuales>['data']>

/** Los fondos del mes, uno por renglón: cuánto queda y qué parte se usó. */
export function ListaFondos({
  fondos,
  periodo,
  cerrado,
}: {
  fondos: Fondos
  periodo: string
  cerrado: boolean
}) {
  const c = useColores()
  const identidad = useIdentidadFondo()

  return (
    <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
      {fondos.map((fondo, i) => {
        const e = estadoFondo(fondo)
        const pasado = e.disponible < 0
        return (
          <View key={fondo.id}>
            {i > 0 && <Separador />}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${fondo.nombre}, ${
                pasado ? 'te pasaste por' : 'quedan'
              } ${formatCurrency(Math.abs(e.disponible))}`}
              accessibilityHint="Ver los gastos del fondo"
              onPress={() =>
                router.push({ pathname: '/fondo/[id]', params: { id: fondo.id, periodo } })
              }
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 14,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <IconoTile identidad={identidad(fondo.nombre)} />
              <View style={{ flex: 1, gap: 7 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <Texto variante="subtitulo" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {fondo.nombre}
                  </Texto>
                  <Texto variante="chico" tenue numberOfLines={1}>
                    {pasado ? 'te pasaste ' : 'quedan '}
                    <Texto style={{ fontWeight: '800', color: pasado ? c.peligro : c.texto }}>
                      {sinCentavos(Math.abs(e.disponible))}
                    </Texto>
                  </Texto>
                </View>
                <BarraConsumo porcentaje={e.porcentaje} nivel={e.nivel} alto={6} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <Texto variante="chico" tenue numberOfLines={1} style={{ flexShrink: 1 }}>
                    Gastaste {sinCentavos(e.gastado)} de {sinCentavos(e.presupuesto)}
                  </Texto>
                  <Texto
                    variante="chico"
                    style={{
                      fontWeight: '700',
                      color: e.nivel === 'ok' ? c.textoTenue : colorNivel(c, e.nivel).texto,
                    }}
                  >
                    {Number.isFinite(e.porcentaje) ? `${Math.round(e.porcentaje)} %` : '—'}
                  </Texto>
                </View>
              </View>
            </Pressable>
          </View>
        )
      })}
      {!cerrado && (
        <>
          {fondos.length > 0 && <Separador />}
          <FilaAccion
            icono="options-outline"
            titulo="Agregar o cambiar fondos"
            onPress={() => router.push('/plantilla')}
          />
        </>
      )}
    </Tarjeta>
  )
}
