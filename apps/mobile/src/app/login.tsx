import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native'
import { Redirect } from 'expo-router'
import { Boton, Campo, Pantalla, Texto, estilosCampo } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { faltanVariables } from '../lib/supabase'
import { useColores } from '../lib/tema'

export default function Login() {
  const { session, ingresar } = useAuth()
  const c = useColores()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session) return <Redirect href="/" />

  const enviar = async () => {
    setError(null)
    setEnviando(true)
    try {
      await ingresar(email.trim(), password)
    } catch (e) {
      setError((e as Error).message)
      setEnviando(false)
    }
  }

  return (
    <Pantalla>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'center' }}
      >
        <View style={{ backgroundColor: c.tarjeta, borderRadius: 12, padding: 24, gap: 16 }}>
          <Texto variante="titulo">FinanzasJG</Texto>
          {faltanVariables.length > 0 && (
            <Text style={{ color: c.errorTexto }}>
              Falta configurar: {faltanVariables.join(', ')}
            </Text>
          )}
          <Campo etiqueta="Email">
            <TextInput
              accessibilityLabel="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              style={estilosCampo(c)}
              placeholderTextColor={c.textoTenue}
              placeholder="tu@email.com"
            />
          </Campo>
          <Campo etiqueta="Contraseña">
            <TextInput
              accessibilityLabel="Contraseña"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              style={estilosCampo(c)}
              onSubmitEditing={enviar}
            />
          </Campo>
          {error && <Text style={{ color: c.errorTexto }}>{error}</Text>}
          <Boton
            titulo={enviando ? 'Ingresando...' : 'Iniciar sesión'}
            onPress={enviar}
            desactivado={enviando}
          />
        </View>
      </KeyboardAvoidingView>
    </Pantalla>
  )
}
