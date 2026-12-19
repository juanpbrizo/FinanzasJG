import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Redirect } from 'expo-router'
import { Boton, Campo, Texto, estilosCampo } from '../componentes/ui'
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
    <View style={{ flex: 1, backgroundColor: '#0F172A' }}>
      {/* Círculos decorativos con los colores del ícono. */}
      <View
        style={{
          position: 'absolute',
          right: -100,
          top: -80,
          width: 260,
          height: 260,
          borderRadius: 130,
          backgroundColor: '#047857',
          opacity: 0.35,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 24,
          top: 150,
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: '#F59E0B',
          opacity: 0.25,
        }}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'space-between' }}
      >
        <SafeAreaView edges={['top']} style={{ paddingHorizontal: 28, paddingTop: 40, gap: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 40 }}>
            <View style={{ width: 9, height: 18, borderRadius: 3, backgroundColor: '#047857' }} />
            <View style={{ width: 9, height: 28, borderRadius: 3, backgroundColor: '#059669' }} />
            <View style={{ width: 9, height: 38, borderRadius: 3, backgroundColor: '#10B981' }} />
          </View>
          <View style={{ gap: 10 }}>
            <Texto variante="titulo" style={{ color: '#FFFFFF', fontSize: 34, lineHeight: 40 }}>
              Tu plata,{'\n'}clara y en orden
            </Texto>
            <Texto style={{ color: '#CBD5E1', fontSize: 16, lineHeight: 24 }}>
              Fondos, tarjetas y cuotas del mes en un solo lugar.
            </Texto>
          </View>
        </SafeAreaView>
        <View
          style={{
            backgroundColor: c.tarjeta,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            padding: 24,
            paddingBottom: 40,
            gap: 16,
          }}
        >
          <Texto variante="seccion">Iniciar sesión</Texto>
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
            titulo={enviando ? 'Ingresando...' : 'Entrar'}
            onPress={enviar}
            desactivado={enviando}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}
