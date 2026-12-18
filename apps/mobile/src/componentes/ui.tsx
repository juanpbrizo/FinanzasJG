import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View, type TextStyle } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useColores, type Colores } from '../lib/tema'

export function Pantalla({ children }: { children: ReactNode }) {
  const c = useColores()
  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: c.fondo, paddingHorizontal: 16 }}
    >
      {children}
    </SafeAreaView>
  )
}

const VARIANTES: Record<string, TextStyle> = {
  titulo: { fontSize: 24, fontWeight: '700' },
  subtitulo: { fontSize: 17, fontWeight: '600' },
  cuerpo: { fontSize: 15 },
  chico: { fontSize: 12 },
}

export function Texto({
  children,
  variante = 'cuerpo',
  tenue = false,
  style,
  numberOfLines,
}: {
  children: ReactNode
  variante?: keyof typeof VARIANTES
  tenue?: boolean
  style?: TextStyle
  numberOfLines?: number
}) {
  const c = useColores()
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[VARIANTES[variante], { color: tenue ? c.textoSuave : c.texto }, style]}
    >
      {children}
    </Text>
  )
}

export function Tarjeta({ children }: { children: ReactNode }) {
  const c = useColores()
  return (
    <View
      style={{
        backgroundColor: c.tarjeta,
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: c.borde,
        gap: 8,
      }}
    >
      {children}
    </View>
  )
}

export function Boton({
  titulo,
  onPress,
  desactivado,
  secundario,
}: {
  titulo: string
  onPress: () => void
  desactivado?: boolean
  secundario?: boolean
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={desactivado}
      style={({ pressed }) => ({
        backgroundColor: secundario ? c.tarjeta : c.primario,
        borderWidth: secundario ? 1 : 0,
        borderColor: c.borde,
        borderRadius: 8,
        paddingVertical: 14,
        alignItems: 'center',
        opacity: desactivado ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <Text
        style={{ color: secundario ? c.texto : c.sobrePrimario, fontWeight: '600', fontSize: 15 }}
      >
        {titulo}
      </Text>
    </Pressable>
  )
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Texto variante="chico" tenue>
        {etiqueta}
      </Texto>
      {children}
    </View>
  )
}

export function estilosCampo(c: Colores): TextStyle {
  return {
    borderWidth: 1,
    borderColor: c.borde,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    color: c.texto,
    backgroundColor: c.tarjeta,
  }
}

export function Cargando() {
  const c = useColores()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={c.texto} />
    </View>
  )
}

/** Barra de consumo de un fondo: verde, ambar desde el 80 % y roja al pasarse. */
export function BarraConsumo({ porcentaje, nivel }: { porcentaje: number; nivel: string }) {
  const c = useColores()
  const color = nivel === 'excedido' ? c.peligro : nivel === 'alerta' ? c.alerta : c.ok
  const ancho = Number.isFinite(porcentaje) ? Math.min(porcentaje, 100) : 100
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ancho) }}
      style={{ height: 8, borderRadius: 4, backgroundColor: c.borde, overflow: 'hidden' }}
    >
      <View style={{ width: `${ancho}%`, height: '100%', backgroundColor: color }} />
    </View>
  )
}
