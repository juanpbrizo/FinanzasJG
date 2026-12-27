import type { ComponentProps, ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  type TextInputProps,
} from 'react-native'
import { formatearMontoEscrito } from '../lib/monto'
import { fuente, useColores } from '../lib/tema'
import { Campo, Texto, estilosCampo } from './ui'

/** Contenedor de las pantallas modales con formulario. */
export function Formulario({ children }: { children: ReactNode }) {
  const c = useColores()
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: c.fondo }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

/** Campo de texto con su etiqueta, que tambien es la etiqueta accesible. */
export function CampoTexto({
  etiqueta,
  grande,
  ...props
}: TextInputProps & { etiqueta: string; grande?: boolean }) {
  const c = useColores()
  return (
    <Campo etiqueta={etiqueta}>
      <TextInput
        accessibilityLabel={etiqueta}
        placeholderTextColor={c.textoTenue}
        {...props}
        style={[
          estilosCampo(c),
          grande
            ? {
                fontSize: 40,
                ...fuente('800'),
                textAlign: 'center',
                borderWidth: 0,
                backgroundColor: 'transparent',
                minHeight: 64,
              }
            : null,
        ]}
      />
    </Campo>
  )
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
