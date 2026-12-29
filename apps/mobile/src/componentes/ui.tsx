import Ionicons from '@expo/vector-icons/Ionicons'
import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  Switch,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { Identidad, NombreIcono } from '../lib/identidad'
import { fuente, sombraSuave, useColores, type Colores } from '../lib/tema'

export function Pantalla({ children }: { children: ReactNode }) {
  const c = useColores()
  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: c.fondo, paddingHorizontal: 20 }}
    >
      {children}
    </SafeAreaView>
  )
}

const VARIANTES: Record<string, TextStyle> = {
  titulo: { fontSize: 28, fontWeight: '800', letterSpacing: -0.3 },
  seccion: { fontSize: 20, fontWeight: '800' },
  subtitulo: { fontSize: 16, fontWeight: '700' },
  cuerpo: { fontSize: 15, fontWeight: '500' },
  chico: { fontSize: 13, fontWeight: '500' },
  etiqueta: { fontSize: 12, fontWeight: '700' },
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
  style?: StyleProp<TextStyle>
  numberOfLines?: number
}) {
  const c = useColores()
  // El peso se traduce a la familia de Manrope que corresponde.
  const { fontWeight, ...resto }: TextStyle =
    StyleSheet.flatten([VARIANTES[variante], { color: tenue ? c.textoTenue : c.texto }, style]) ??
    {}
  return (
    <Text numberOfLines={numberOfLines} style={[resto, fuente(fontWeight)]}>
      {children}
    </Text>
  )
}

/**
 * Monto grande con los decimales atenuados: "$ 135.500" y ",00" más chico.
 * Recibe el texto ya formateado (formatCurrency).
 */
export function Monto({
  texto,
  tamano = 16,
  color,
  colorDecimales,
}: {
  texto: string
  tamano?: number
  color?: string
  colorDecimales?: string
}) {
  const c = useColores()
  const coma = texto.lastIndexOf(',')
  const entero = coma >= 0 ? texto.slice(0, coma) : texto
  const decimales = coma >= 0 ? texto.slice(coma) : ''
  return (
    <Text
      numberOfLines={1}
      style={[
        { fontSize: tamano, color: color ?? c.texto, letterSpacing: tamano >= 28 ? -0.5 : 0 },
        fuente('800'),
      ]}
    >
      {entero}
      {decimales ? (
        <Text
          style={{
            fontSize: Math.round(tamano * (tamano < 20 ? 0.8 : 0.6)),
            color: colorDecimales ?? c.textoTenue,
          }}
        >
          {decimales}
        </Text>
      ) : null}
    </Text>
  )
}

export function Tarjeta({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const c = useColores()
  return (
    <View
      style={[
        { backgroundColor: c.tarjeta, borderRadius: 20, padding: 16, gap: 10 },
        sombraSuave(c),
        style,
      ]}
    >
      {children}
    </View>
  )
}

/** Tarjeta oscura que destaca el dato principal de la pantalla. */
export function TarjetaDestacada({ children }: { children: ReactNode }) {
  const c = useColores()
  return (
    <View style={{ backgroundColor: c.destacado, borderRadius: 24, padding: 20, gap: 14 }}>
      {children}
    </View>
  )
}

type VarianteBoton = 'primario' | 'suave' | 'secundario' | 'peligro'

export function Boton({
  titulo,
  onPress,
  desactivado,
  secundario,
  variante,
  icono,
  compacto,
}: {
  titulo: string
  onPress: () => void
  desactivado?: boolean
  /** Atajo de variante="secundario" (borde y fondo de tarjeta). */
  secundario?: boolean
  variante?: VarianteBoton
  icono?: NombreIcono
  compacto?: boolean
}) {
  const c = useColores()
  const v: VarianteBoton = variante ?? (secundario ? 'secundario' : 'primario')
  const colores = {
    primario: { fondo: c.primario, texto: c.sobrePrimario, borde: c.primario },
    suave: { fondo: c.primarioSuave, texto: c.sobrePrimarioSuave, borde: c.primarioSuave },
    secundario: { fondo: c.tarjeta, texto: c.texto, borde: c.borde },
    peligro: { fondo: c.errorFondo, texto: c.peligro, borde: c.errorFondo },
  }[v]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desactivado }}
      onPress={onPress}
      disabled={desactivado}
      style={({ pressed }) => ({
        backgroundColor: colores.fondo,
        borderWidth: 1.5,
        borderColor: colores.borde,
        borderRadius: 16,
        minHeight: compacto ? 44 : 52,
        paddingHorizontal: 18,
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: desactivado ? 0.5 : pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {icono && <Ionicons name={icono} size={18} color={colores.texto} />}
      <Text style={[{ color: colores.texto, fontSize: compacto ? 14 : 16 }, fuente('700')]}>
        {titulo}
      </Text>
    </Pressable>
  )
}

/** Acción chica en forma de píldora (por ejemplo "+ Cuenta" en un encabezado). */
export function BotonPildora({
  titulo,
  onPress,
  icono = 'add',
}: {
  titulo: string
  onPress: () => void
  icono?: NombreIcono
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        height: 40,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: c.primarioSuave,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name={icono} size={16} color={c.sobrePrimarioSuave} />
      <Text style={[{ color: c.sobrePrimarioSuave, fontSize: 14 }, fuente('800')]}>{titulo}</Text>
    </Pressable>
  )
}

/** Título grande de una pestaña con una acción opcional a la derecha. */
export function Encabezado({ titulo, accion }: { titulo: string; accion?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 12,
        paddingBottom: 16,
      }}
    >
      <Texto variante="titulo" style={{ flexShrink: 1 }}>
        {titulo}
      </Texto>
      {accion}
    </View>
  )
}

/** Título de sección con un enlace opcional ("Ver todos", "Mover plata"). */
export function Seccion({
  titulo,
  enlace,
  onEnlace,
}: {
  titulo: string
  enlace?: string
  onEnlace?: () => void
}) {
  const c = useColores()
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 8,
      }}
    >
      <Texto variante="seccion">{titulo}</Texto>
      {enlace && onEnlace && (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={onEnlace}>
          <Texto style={{ color: c.okTexto, fontWeight: '700', fontSize: 14 }}>{enlace}</Texto>
        </Pressable>
      )}
    </View>
  )
}

/** Cuadradito de color con un ícono, que identifica un fondo o una cuenta. */
export function IconoTile({
  identidad,
  tamano = 44,
  iniciales,
}: {
  identidad: Identidad
  tamano?: number
  iniciales?: string
}) {
  return (
    <View
      style={{
        width: tamano,
        height: tamano,
        borderRadius: Math.round(tamano * 0.32),
        backgroundColor: identidad.fondo,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {iniciales ? (
        <Text style={[{ color: identidad.color, fontSize: tamano * 0.34 }, fuente('800')]}>
          {iniciales}
        </Text>
      ) : (
        <Ionicons name={identidad.icono} size={Math.round(tamano * 0.46)} color={identidad.color} />
      )}
    </View>
  )
}

/** Fila de lista: ícono, título con detalle y un monto a la derecha. */
export function FilaLista({
  identidad,
  iniciales,
  titulo,
  detalle,
  lineasDetalle = 1,
  monto,
  colorMonto,
  derecha,
  onPress,
  accessibilityHint,
  apagada,
}: {
  identidad: Identidad
  iniciales?: string
  titulo: string
  detalle?: string
  lineasDetalle?: number
  monto?: string
  colorMonto?: string
  derecha?: ReactNode
  onPress?: () => void
  accessibilityHint?: string
  apagada?: boolean
}) {
  const contenido = (
    <>
      <IconoTile identidad={identidad} iniciales={iniciales} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="subtitulo" numberOfLines={1} style={{ fontSize: 15 }}>
          {titulo}
        </Texto>
        {!!detalle && (
          <Texto variante="chico" tenue numberOfLines={lineasDetalle}>
            {detalle}
          </Texto>
        )}
      </View>
      {monto !== undefined && <Monto texto={monto} tamano={15} color={colorMonto} />}
      {derecha}
    </>
  )
  const estilo: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    minHeight: 64,
    opacity: apagada ? 0.6 : 1,
  }
  if (!onPress) return <View style={estilo}>{contenido}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [estilo, pressed && { opacity: 0.6 }]}
    >
      {contenido}
    </Pressable>
  )
}

export function Separador() {
  const c = useColores()
  return <View style={{ height: 1, backgroundColor: c.suave }} />
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Texto variante="chico" tenue style={{ fontWeight: '700' }}>
        {etiqueta}
      </Texto>
      {children}
    </View>
  )
}

/** Interruptor con su título y una explicación opcional. */
export function Interruptor({
  titulo,
  detalle,
  valor,
  onCambio,
  desactivado,
}: {
  titulo: string
  detalle?: string
  valor: boolean
  onCambio: (valor: boolean) => void
  desactivado?: boolean
}) {
  const c = useColores()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto style={{ fontWeight: '700' }}>{titulo}</Texto>
        {!!detalle && (
          <Texto variante="chico" tenue>
            {detalle}
          </Texto>
        )}
      </View>
      <Switch
        accessibilityLabel={titulo}
        value={valor}
        onValueChange={onCambio}
        disabled={desactivado}
        trackColor={{ true: c.primario, false: c.borde }}
        thumbColor="#FFFFFF"
      />
    </View>
  )
}

/** Fila con ícono que lleva a otra pantalla o abre una sección. */
export function FilaAccion({
  icono,
  titulo,
  detalle,
  onPress,
  abierta,
}: {
  icono: NombreIcono
  titulo: string
  detalle?: string
  onPress: () => void
  /** Si se pasa, la fila despliega contenido y muestra la flecha hacia abajo o arriba. */
  abierta?: boolean
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={abierta === undefined ? undefined : { expanded: abierta }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingVertical: 8,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icono} size={22} color={c.primario} />
      <View style={{ flex: 1, gap: 1 }}>
        <Texto variante="subtitulo" style={{ fontSize: 15 }}>
          {titulo}
        </Texto>
        {!!detalle && (
          <Texto variante="chico" tenue>
            {detalle}
          </Texto>
        )}
      </View>
      <Ionicons
        name={abierta === undefined ? 'chevron-forward' : abierta ? 'chevron-up' : 'chevron-down'}
        size={18}
        color={c.textoTenue}
      />
    </Pressable>
  )
}

/** Pantalla o lista sin datos: qué va acá y el botón para empezar. */
export function Vacio({
  icono,
  titulo,
  detalle,
  accion,
  onAccion,
}: {
  icono: NombreIcono
  titulo: string
  detalle?: string
  accion?: string
  onAccion?: () => void
}) {
  const c = useColores()
  return (
    <Tarjeta style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24 }}>
      <IconoTile tamano={56} identidad={{ icono, color: c.primario, fondo: c.primarioSuave }} />
      <Texto variante="subtitulo" style={{ textAlign: 'center' }}>
        {titulo}
      </Texto>
      {!!detalle && (
        <Texto tenue style={{ textAlign: 'center' }}>
          {detalle}
        </Texto>
      )}
      {!!accion && onAccion && <Boton titulo={accion} compacto onPress={onAccion} />}
    </Tarjeta>
  )
}

export function estilosCampo(c: Colores): TextStyle {
  return {
    borderWidth: 1.5,
    borderColor: c.borde,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 52,
    paddingVertical: 12,
    fontSize: 16,
    color: c.texto,
    backgroundColor: c.tarjeta,
    ...fuente('600'),
  }
}

export function Cargando() {
  const c = useColores()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <ActivityIndicator color={c.primario} />
    </View>
  )
}

/** Color del estado de un fondo: verde, ambar desde el 80 % y rojo al pasarse. */
export function colorNivel(c: Colores, nivel: string) {
  return nivel === 'excedido'
    ? { barra: c.peligro, texto: c.peligro }
    : nivel === 'alerta'
      ? { barra: c.alerta, texto: c.alertaTexto }
      : { barra: c.ok, texto: c.okTexto }
}

/** Barra de consumo de un fondo: verde, ambar desde el 80 % y roja al pasarse. */
export function BarraConsumo({
  porcentaje,
  nivel,
  alto = 8,
  pista,
  color,
}: {
  porcentaje: number
  nivel: string
  alto?: number
  pista?: string
  color?: string
}) {
  const c = useColores()
  const relleno = color ?? colorNivel(c, nivel).barra
  const ancho = Number.isFinite(porcentaje) ? Math.max(0, Math.min(porcentaje, 100)) : 100
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ancho) }}
      style={{
        height: alto,
        borderRadius: alto / 2,
        backgroundColor: pista ?? c.pista,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: `${ancho}%`,
          height: '100%',
          borderRadius: alto / 2,
          backgroundColor: relleno,
        }}
      />
    </View>
  )
}
