import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import {
  desplazarPeriodo,
  formatCurrency,
  formatMonthLabel,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { estadoFondo, fondosEnAlerta } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useFondosMensuales,
  useMutateInicializarPeriodo,
  usePeriodo,
  useResumenPeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { AnalisisMes } from '../../componentes/AnalisisMes'
import { MetasAhorro } from '../../componentes/MetasAhorro'
import { CierreMes } from '../../componentes/CierreMes'
import { IngresosDelMes } from '../../componentes/IngresosDelMes'
import { Pendientes } from '../../componentes/Pendientes'
import { BarraConsumo, Boton, Cargando, Pantalla, Tarjeta, Texto } from '../../componentes/ui'
import { useColores } from '../../lib/tema'

const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function Fila({ etiqueta, valor }: { etiqueta: string; valor: number | null | undefined }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Texto tenue>{etiqueta}</Texto>
      <Texto style={{ fontWeight: '600' }}>{formatCurrency(valor ?? 0)}</Texto>
    </View>
  )
}

export default function PantallaMes() {
  const c = useColores()
  const [periodo, setPeriodo] = useState(periodoActual())
  const { data: periodoData, isLoading, error, refetch, isRefetching } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos, isLoading: cargandoFondos } = useFondosMensuales(periodoData?.id)
  const inicializar = useMutateInicializarPeriodo()

  const alertas = fondosEnAlerta(fondos)
  const cerrado = periodoData?.estado === 'cerrado'

  const cambiarMes = (meses: number) => setPeriodo((p) => desplazarPeriodo(p, meses))

  return (
    <Pantalla>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 12,
        }}
      >
        <Pressable accessibilityLabel="Mes anterior" hitSlop={12} onPress={() => cambiarMes(-1)}>
          <Ionicons name="chevron-back" size={26} color={c.texto} />
        </Pressable>
        <Texto variante="titulo">{mayusculaInicial(formatMonthLabel(periodo))}</Texto>
        <Pressable accessibilityLabel="Mes siguiente" hitSlop={12} onPress={() => cambiarMes(1)}>
          <Ionicons name="chevron-forward" size={26} color={c.texto} />
        </Pressable>
      </View>

      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Tarjeta>
          <Texto>No se pudo cargar el mes: {(error as Error).message}</Texto>
          <Boton titulo="Reintentar" secundario onPress={() => refetch()} />
        </Tarjeta>
      ) : !periodoData ? (
        <Tarjeta>
          <Texto variante="subtitulo">Este mes todavía no está armado</Texto>
          <Texto tenue>
            Se crean los fondos y categorías desde tu plantilla y se arrastra lo que sobró del mes
            anterior.
          </Texto>
          <Boton
            titulo={inicializar.isPending ? 'Armando…' : 'Armar el mes'}
            desactivado={inicializar.isPending}
            onPress={() => inicializar.mutate(periodo)}
          />
          {inicializar.error && (
            <Texto style={{ color: c.peligro }}>{(inicializar.error as Error).message}</Texto>
          )}
        </Tarjeta>
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 12, paddingBottom: 96 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
        >
          <Pendientes />
          {cerrado && (
            <Texto tenue style={{ textAlign: 'center' }}>
              Mes cerrado: solo lectura.
            </Texto>
          )}
          <Tarjeta>
            <Fila etiqueta="Ingresos" valor={resumen?.total_ingresos} />
            <Fila etiqueta="Presupuestado" valor={resumen?.total_presupuestado} />
            <Fila etiqueta="Gastado" valor={resumen?.total_gastado} />
            <Fila etiqueta="Sin asignar" valor={resumen?.dinero_sin_asignar} />
          </Tarjeta>

          <IngresosDelMes periodo={periodo} periodoId={periodoData.id} cerrado={cerrado} />

          {alertas.length > 0 && (
            <View
              accessibilityRole="alert"
              style={{ backgroundColor: c.avisoFondo, borderRadius: 12, padding: 12, gap: 4 }}
            >
              {alertas.map((a) => (
                <Texto key={a.fondo.id} style={{ color: c.avisoTexto }}>
                  {a.nivel === 'excedido'
                    ? `${a.fondo.nombre}: te pasaste por ${formatCurrency(-a.disponible)}`
                    : `${a.fondo.nombre}: usaste el ${Math.round(a.porcentaje)} %`}
                </Texto>
              ))}
            </View>
          )}

          <AnalisisMes periodo={periodo} fondos={fondos} />

          {cargandoFondos ? (
            <Cargando />
          ) : (
            (fondos ?? []).map((fondo) => {
              const e = estadoFondo(fondo)
              return (
                <Pressable
                  key={fondo.id}
                  accessibilityRole="button"
                  accessibilityHint="Ver los gastos del fondo"
                  onPress={() =>
                    router.push({ pathname: '/fondo/[id]', params: { id: fondo.id, periodo } })
                  }
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                >
                  <Tarjeta>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Texto variante="subtitulo">{fondo.nombre}</Texto>
                      <Texto tenue>
                        {Number.isFinite(e.porcentaje) ? `${Math.round(e.porcentaje)} %` : '—'}
                      </Texto>
                    </View>
                    <BarraConsumo porcentaje={e.porcentaje} nivel={e.nivel} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Texto variante="chico" tenue>
                        Gastado {formatCurrency(e.gastado)} de {formatCurrency(e.presupuesto)}
                      </Texto>
                      <Texto
                        variante="chico"
                        style={{ color: e.disponible < 0 ? c.peligro : c.textoSuave }}
                      >
                        Quedan {formatCurrency(e.disponible)}
                      </Texto>
                    </View>
                  </Tarjeta>
                </Pressable>
              )
            })
          )}

          {!cerrado && (fondos?.length ?? 0) > 1 && (
            <Boton
              secundario
              titulo="Mover plata entre fondos"
              onPress={() => router.push({ pathname: '/transferencia', params: { periodo } })}
            />
          )}
          {!cerrado && (
            <Boton
              secundario
              titulo="Importar extracto o resumen"
              onPress={() => router.push({ pathname: '/importar', params: { periodo } })}
            />
          )}
          <Boton secundario titulo="Evolución anual" onPress={() => router.push('/anual')} />
          <MetasAhorro />
          <CierreMes periodo={periodo} cerrado={cerrado} />
        </ScrollView>
      )}

      {periodoData && !cerrado && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cargar gasto"
          onPress={() => router.push({ pathname: '/gasto', params: { periodo } })}
          style={({ pressed }) => ({
            position: 'absolute',
            right: 20,
            bottom: 20,
            width: 60,
            height: 60,
            borderRadius: 30,
            backgroundColor: c.primario,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.8 : 1,
            elevation: 4,
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 3 },
          })}
        >
          <Ionicons name="add" size={32} color={c.sobrePrimario} />
        </Pressable>
      )}
    </Pantalla>
  )
}
