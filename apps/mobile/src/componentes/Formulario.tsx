import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  type TextInputProps,
} from 'react-native'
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

/** Muestra un monto guardado (numero) en el formato que se escribe: "1234,5". */
export function montoParaEditar(monto: number | string | null | undefined): string {
  const n = Number(monto)
  return Number.isFinite(n) && n !== 0 ? String(n).replace('.', ',') : ''
}
