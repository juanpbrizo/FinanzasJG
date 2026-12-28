import { useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatearMontoEscrito } from '../lib/monto'
import { fuente, useColores } from '../lib/tema'
import { Campo, Tarjeta, Texto, estilosCampo } from './ui'

/**
 * Contenedor de las pantallas modales con formulario. `pie` (errores y botón de
 * guardar) queda fijo abajo, siempre a la vista.
 */
export function Formulario({ children, pie }: { children: ReactNode; pie?: ReactNode }) {
  const c = useColores()
  const insets = useSafeAreaInsets()
  const raiz = useRef<ComponentRef<typeof View>>(null)
  // Lo que ocupa el encabezado por encima: en iPhone hay que descontarlo para
  // que el teclado no tape el pie.
  const [arriba, setArriba] = useState(0)
  return (
    <View
      ref={raiz}
      onLayout={() => raiz.current?.measureInWindow((_x, y) => setArriba(y || 0))}
      style={{ flex: 1, backgroundColor: c.fondo }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={arriba}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 22, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
        {!!pie && (
          <View
            style={{
              gap: 10,
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 16),
              backgroundColor: c.fondo,
              borderTopWidth: 1,
              borderTopColor: c.borde,
            }}
          >
            {pie}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  )
}

/** Monto principal de un formulario: número grande dentro de una tarjeta. */
export function MontoPrincipal({
  accion,
  etiqueta,
  ...props
}: ComponentProps<typeof CampoMonto> & {
  /** Va arriba a la derecha: por ejemplo, elegir pesos o dólares. */
  accion?: ReactNode
}) {
  return (
    <Tarjeta style={{ gap: 4 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 40,
        }}
      >
        <Texto variante="chico" tenue style={{ fontWeight: '700' }}>
          {etiqueta}
        </Texto>
        {accion}
      </View>
      <CampoMonto {...props} etiqueta={etiqueta} grande />
    </Tarjeta>
  )
}

/** Campo de texto con su etiqueta, que tambien es la etiqueta accesible. */
export function CampoTexto({
  etiqueta,
  grande,
  ...props
}: TextInputProps & { etiqueta: string; grande?: boolean }) {
  const c = useColores()
  const [enfocado, setEnfocado] = useState(false)
  const campo = (
    <TextInput
      accessibilityLabel={etiqueta}
      placeholderTextColor={c.textoTenue}
      selectionColor={c.primario}
      {...props}
      onFocus={(e) => {
        setEnfocado(true)
        props.onFocus?.(e)
      }}
      onBlur={(e) => {
        setEnfocado(false)
        props.onBlur?.(e)
      }}
      style={[
        estilosCampo(c),
        // El navegador dibuja su propio recuadro de foco: se usa el de la app.
        Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
        enfocado ? { borderColor: c.primario } : null,
        grande
          ? {
              fontSize: 40,
              ...fuente('800'),
              textAlign: 'center',
              borderWidth: 0,
              backgroundColor: 'transparent',
              minHeight: 64,
              paddingHorizontal: 0,
              paddingVertical: 4,
            }
          : null,
      ]}
    />
  )
  // El campo grande vive en MontoPrincipal, que ya muestra la etiqueta.
  return grande ? campo : <Campo etiqueta={etiqueta}>{campo}</Campo>
}

/** Campo para montos: agrega los puntos de miles mientras se escribe. */
export function CampoMonto({
  value,
  onChangeText,
  ...props
}: Omit<ComponentProps<typeof CampoTexto>, 'value' | 'onChangeText'> & {
  value: string
  onChangeText: (texto: string) => void
}) {
  return (
    <CampoTexto
      keyboardType="decimal-pad"
      {...props}
      value={value}
      onChangeText={(texto) => onChangeText(formatearMontoEscrito(texto, value))}
    />
  )
}

export function MensajeError({ children }: { children: ReactNode }) {
  const c = useColores()
  if (!children) return null
  return (
    <Texto
      style={{ color: c.errorTexto, backgroundColor: c.errorFondo, padding: 12, borderRadius: 14 }}
    >
      {children}
    </Texto>
  )
}
