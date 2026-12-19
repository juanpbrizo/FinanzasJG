import Ionicons from '@expo/vector-icons/Ionicons'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import { resumenPendiente } from '@finanzasjg/core/tarjetas/resumenMes'
import {
  useResumenesAPagar,
  useResumenTarjetas,
  useTarjetas,
} from '@finanzasjg/core/tarjetas/hooks'
import {
  BarraConsumo,
  Boton,
  BotonPildora,
  Cargando,
  Encabezado,
  Monto,
  Pantalla,
  Separador,
  Tarjeta,
  Texto,
} from '../../componentes/ui'
import { colorTarjeta } from '../../lib/identidad'
import { useColores } from '../../lib/tema'

/** Alto de una tarjeta y de la franja que se ve de cada una cuando están apiladas. */
const ALTO_TARJETA = 200
const FRANJA = 68

type DatosTarjeta = {
  id: string
  nombre: string
  marca?: string | null
  entidad?: string | null
  dia_cierre: number
  dia_vencimiento: number
  activa: boolean
}

/** Cara de la tarjeta: nombre y marca arriba (lo que se ve en la pila), monto a pagar y fechas. */
function CaraTarjeta({
  t,
  aPagar,
  vencimiento,
}: {
  t: DatosTarjeta
  aPagar: number | null
  vencimiento: string | null
}) {
  const fondo = colorTarjeta(`${t.entidad ?? ''} ${t.nombre}`)
  return (
    <View
      style={{
        height: ALTO_TARJETA,
        borderRadius: 22,
        padding: 20,
        backgroundColor: fondo,
        overflow: 'hidden',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
      }}
    >
      {/* Círculos decorativos, como en el diseño. */}
      <View
        style={{
          position: 'absolute',
          right: -50,
          top: -60,
          width: 190,
          height: 190,
          borderRadius: 95,
          backgroundColor: '#FFFFFF',
          opacity: 0.1,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 40,
          bottom: -70,
          width: 140,
          height: 140,
          borderRadius: 70,
          backgroundColor: '#FFFFFF',
          opacity: 0.07,
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 28 }}>
        <Texto
          numberOfLines={1}
          style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 18, flex: 1 }}
        >
          {t.nombre}
        </Texto>
        {!!t.marca && (
          <Texto style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16, letterSpacing: 1 }}>
            {t.marca.toUpperCase()}
          </Texto>
        )}
      </View>
      <View style={{ gap: 2 }}>
        <Texto variante="etiqueta" style={{ color: 'rgba(255,255,255,0.8)' }}>
          {aPagar !== null ? 'A pagar este resumen' : 'Sin resumen pendiente'}
        </Texto>
        <Monto
          texto={formatCurrency(aPagar ?? 0)}
          tamano={30}
          color="#FFFFFF"
          colorDecimales="rgba(255,255,255,0.75)"
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Texto variante="chico" style={{ color: 'rgba(255,255,255,0.85)', fontWeight: '600' }}>
          {t.entidad ? `${t.entidad} · ` : ''}Cierra el {t.dia_cierre}
          {t.activa ? '' : ' · inactiva'}
        </Texto>
        <Texto variante="chico" style={{ color: '#FDE68A', fontWeight: '800' }}>
          {vencimiento ? `Vence ${formatDate(vencimiento)}` : `Vence el ${t.dia_vencimiento}`}
        </Texto>
      </View>
    </View>
  )
}

/** Una tarjeta de la pila: se desliza a su lugar cuando se abre o cierra otra. */
function TarjetaApilada({
  indice,
  abierta,
  movimientoReducido,
  onPress,
  etiqueta,
  children,
}: {
  indice: number
  abierta: number | null
  movimientoReducido: boolean
  onPress: () => void
  etiqueta: string
  children: ReactNode
}) {
  const oculta = abierta !== null && abierta !== indice
  const destino = abierta === null ? indice * FRANJA : abierta === indice ? 0 : ALTO_TARJETA + 400
  const [y] = useState(() => new Animated.Value(destino))
  const [opacidad] = useState(() => new Animated.Value(oculta ? 0 : 1))

  useEffect(() => {
    if (movimientoReducido) {
      y.setValue(destino)
      opacidad.setValue(oculta ? 0 : 1)
      return
    }
    Animated.parallel([
      Animated.spring(y, {
        toValue: destino,
        useNativeDriver: true,
        damping: 22,
        stiffness: 220,
        mass: 0.9,
      }),
      Animated.timing(opacidad, {
        toValue: oculta ? 0 : 1,
        duration: oculta ? 160 : 240,
        useNativeDriver: true,
      }),
    ]).start()
  }, [destino, oculta, movimientoReducido, y, opacidad])

  return (
    <Animated.View
      pointerEvents={oculta ? 'none' : 'auto'}
      importantForAccessibility={oculta ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={oculta}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        zIndex: indice,
        elevation: indice + 1,
        opacity: opacidad,
        transform: [{ translateY: y }],
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -2 },
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={abierta === indice ? 'Volver a todas las tarjetas' : 'Ver el detalle'}
        onPress={onPress}
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
      >
        {children}
      </Pressable>
    </Animated.View>
  )
}

export default function PantallaTarjetas() {
  const c = useColores()
  const { data: tarjetas, isLoading, error, refetch, isRefetching } = useTarjetas()
  const { data: resumen } = useResumenTarjetas()
  const { data: aPagar } = useResumenesAPagar()
  const [abierta, setAbierta] = useState<number | null>(null)
  const [movimientoReducido, setMovimientoReducido] = useState(false)
  const [aparicion] = useState(() => new Animated.Value(0))

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setMovimientoReducido)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setMovimientoReducido)
    return () => sub.remove()
  }, [])

  // El detalle aparece después de que la tarjeta sube.
  useEffect(() => {
    aparicion.setValue(0)
    if (abierta === null) return
    if (movimientoReducido) return aparicion.setValue(1)
    Animated.timing(aparicion, {
      toValue: 1,
      duration: 260,
      delay: 120,
      useNativeDriver: true,
    }).start()
  }, [abierta, movimientoReducido, aparicion])

  // En Android, el botón Atrás cierra la tarjeta abierta antes de salir.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (abierta === null) return false
        setAbierta(null)
        return true
      })
      return () => sub.remove()
    }, [abierta]),
  )

  const lista = tarjetas ?? []
  const datos = lista.map((t) => {
    const r = resumen?.[t.id]
    const limite = r?.limite_total ?? Number(t.limite_total)
    const comprometido = r?.comprometido ?? 0
    const porcentaje = limite > 0 ? (comprometido / limite) * 100 : 0
    const nivel = porcentaje > 100 ? 'excedido' : porcentaje >= 80 ? 'alerta' : 'ok'
    const resumenTarjeta = aPagar?.find((x) => x.tarjeta.id === t.id)
    const proximo = resumenTarjeta ? resumenPendiente(resumenTarjeta) : null
    return {
      t,
      limite,
      comprometido,
      porcentaje,
      nivel,
      disponible: r?.disponible ?? limite,
      proximo,
    }
  })
  const seleccionada = abierta !== null ? datos[abierta] : null
  const altoPila =
    abierta !== null ? ALTO_TARJETA : Math.max(0, lista.length - 1) * FRANJA + ALTO_TARJETA

  return (
    <Pantalla>
      <Encabezado
        titulo="Tarjetas"
        accion={<BotonPildora titulo="Tarjeta" onPress={() => router.push('/tarjeta/editar')} />}
      />
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 16, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
        >
          {!lista.length && (
            <Tarjeta>
              <Texto tenue>Todavía no cargaste tarjetas.</Texto>
            </Tarjeta>
          )}

          {lista.length > 0 && (
            <View style={{ height: altoPila }}>
              {datos.map((d, i) => (
                <TarjetaApilada
                  key={d.t.id}
                  indice={i}
                  abierta={abierta}
                  movimientoReducido={movimientoReducido}
                  etiqueta={`Tarjeta ${d.t.nombre}${
                    d.proximo ? `, a pagar ${formatCurrency(d.proximo.total)}` : ''
                  }`}
                  onPress={() => setAbierta((a) => (a === i ? null : i))}
                >
                  <CaraTarjeta
                    t={d.t}
                    aPagar={d.proximo?.total ?? null}
                    vencimiento={d.proximo?.vencimiento ?? null}
                  />
                </TarjetaApilada>
              ))}
            </View>
          )}

          {seleccionada ? (
            <Animated.View
              style={{
                gap: 14,
                opacity: aparicion,
                transform: [
                  {
                    translateY: aparicion.interpolate({
                      inputRange: [0, 1],
                      outputRange: [16, 0],
                    }),
                  },
                ],
              }}
            >
              <Tarjeta>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Texto tenue style={{ fontWeight: '700' }}>
                    Disponible
                  </Texto>
                  <Texto style={{ fontWeight: '800' }}>
                    {formatCurrency(seleccionada.disponible)}
                  </Texto>
                </View>
                <BarraConsumo porcentaje={seleccionada.porcentaje} nivel={seleccionada.nivel} />
                <Texto variante="chico" tenue>
                  Comprometido {formatCurrency(seleccionada.comprometido)} de{' '}
                  {formatCurrency(seleccionada.limite)}
                </Texto>
              </Tarjeta>

              <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
                <AccionFila
                  icono="list-outline"
                  titulo="Compras y cuotas"
                  onPress={() =>
                    router.push({ pathname: '/tarjeta/[id]', params: { id: seleccionada.t.id } })
                  }
                />
                <Separador />
                <AccionFila
                  icono="add-circle-outline"
                  titulo="Nueva compra en cuotas"
                  onPress={() =>
                    router.push({
                      pathname: '/compra/nueva',
                      params: { tarjeta: seleccionada.t.id },
                    })
                  }
                />
                <Separador />
                <AccionFila
                  icono="create-outline"
                  titulo="Editar tarjeta"
                  onPress={() =>
                    router.push({ pathname: '/tarjeta/editar', params: { id: seleccionada.t.id } })
                  }
                />
              </Tarjeta>

              <Boton
                titulo="Ver todas las tarjetas"
                variante="secundario"
                icono="albums-outline"
                onPress={() => setAbierta(null)}
              />
            </Animated.View>
          ) : (
            <>
              {lista.length > 1 && (
                <Texto variante="chico" tenue style={{ textAlign: 'center' }}>
                  Tocá una tarjeta para ver el detalle
                </Texto>
              )}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {lista.length > 0 && (
                  <View style={{ flex: 1 }}>
                    <Boton
                      titulo="Nueva compra"
                      icono="add"
                      compacto
                      onPress={() => router.push('/compra/nueva')}
                    />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Boton
                    titulo="Suscripciones"
                    variante="suave"
                    icono="repeat"
                    compacto
                    onPress={() => router.push('/suscripciones')}
                  />
                </View>
              </View>
            </>
          )}
        </ScrollView>
      )}
    </Pantalla>
  )
}

function AccionFila({
  icono,
  titulo,
  onPress,
}: {
  icono: keyof typeof Ionicons.glyphMap
  titulo: string
  onPress: () => void
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icono} size={22} color={c.primario} />
      <Texto variante="subtitulo" style={{ flex: 1, fontSize: 15 }}>
        {titulo}
      </Texto>
      <Ionicons name="chevron-forward" size={18} color={c.textoTenue} />
    </Pressable>
  )
}
