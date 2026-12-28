import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Redirect } from 'expo-router'
import logoGoogle from '../../assets/google.png'
import { CampoTexto, MensajeError } from '../componentes/Formulario'
import { Boton, Texto } from '../componentes/ui'
import { EmailSinConfirmar, useAuth } from '../lib/auth'
import { emailValido, problemaClave } from '../lib/erroresAuth'
import { googleActivado } from '../lib/google'
import { faltanVariables } from '../lib/supabase'
import { useColores } from '../lib/tema'

type Paso = 'ingresar' | 'crear' | 'confirmar' | 'recuperar' | 'clave-nueva'

const TITULOS: Record<Paso, string> = {
  ingresar: 'Iniciar sesión',
  crear: 'Crear cuenta',
  confirmar: 'Confirmá tu email',
  recuperar: 'Recuperar contraseña',
  'clave-nueva': 'Contraseña nueva',
}

const BOTONES: Record<Paso, [string, string]> = {
  ingresar: ['Entrar', 'Ingresando…'],
  crear: ['Crear cuenta', 'Creando…'],
  confirmar: ['Confirmar', 'Confirmando…'],
  recuperar: ['Enviarme el código', 'Enviando…'],
  'clave-nueva': ['Guardar y entrar', 'Guardando…'],
}

function Enlace({ titulo, onPress }: { titulo: string; onPress: () => void }) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Texto style={{ color: c.okTexto, fontWeight: '700', textAlign: 'center' }}>{titulo}</Texto>
    </Pressable>
  )
}

/** Logo y texto como los pide Google para sus botones. */
function BotonGoogle({ onPress, desactivado }: { onPress: () => void; desactivado: boolean }) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: desactivado }}
      onPress={onPress}
      disabled={desactivado}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 52,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: c.borde,
        backgroundColor: '#FFFFFF',
        opacity: desactivado ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      <Image source={logoGoogle} style={{ width: 20, height: 20 }} />
      <Texto style={{ color: '#1F1F1F', fontWeight: '700' }}>Continuar con Google</Texto>
    </Pressable>
  )
}

export default function Login() {
  const auth = useAuth()
  const c = useColores()
  const [paso, setPaso] = useState<Paso>('ingresar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // El botón aparece solo cuando Google está activado en Supabase.
  const { data: conGoogle } = useQuery({
    queryKey: ['google-activado'],
    queryFn: googleActivado,
    enabled: faltanVariables.length === 0,
  })

  if (auth.session) return <Redirect href="/" />

  const mail = email.trim().toLowerCase()
  const pideClave = paso === 'ingresar' || paso === 'crear' || paso === 'clave-nueva'
  const pideCodigo = paso === 'confirmar' || paso === 'clave-nueva'

  const ir = (nuevo: Paso) => {
    setPaso(nuevo)
    setError(null)
    setAviso(null)
    setCodigo('')
    if (nuevo !== 'confirmar') setPassword('')
  }

  const acciones: Record<Paso, () => Promise<void>> = {
    async ingresar() {
      try {
        await auth.ingresar(mail, password)
      } catch (e) {
        if (!(e instanceof EmailSinConfirmar)) throw e
        ir('confirmar')
        // Si hace poco se mandó uno, Supabase no manda otro: sirve el anterior.
        await auth.reenviarCodigo(mail).catch(() => undefined)
      }
    },
    async crear() {
      if (await auth.crearCuenta(mail, password)) ir('confirmar')
    },
    confirmar: () => auth.confirmarEmail(mail, codigo),
    async recuperar() {
      await auth.pedirCodigoClave(mail)
      ir('clave-nueva')
    },
    'clave-nueva': () => auth.cambiarClave(mail, codigo, password),
  }

  const intentar = async (accion: () => Promise<void>) => {
    if (enviando) return
    setError(null)
    setAviso(null)
    setEnviando(true)
    try {
      await accion()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const enviar = () => {
    if (!emailValido(mail)) return setError('Revisá el email: no parece válido.')
    if (pideCodigo && codigo.length < 6) return setError('Escribí el código que te mandamos.')
    if (pideClave && !password) return setError('Falta la contraseña.')
    if (pideClave && paso !== 'ingresar') {
      const problema = problemaClave(password)
      if (problema) return setError(problema)
    }
    return intentar(acciones[paso])
  }

  const reenviar = () =>
    intentar(async () => {
      await (paso === 'confirmar' ? auth.reenviarCodigo(mail) : auth.pedirCodigoClave(mail))
      setAviso('Te mandamos un código nuevo.')
    })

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
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: 28 }}
          keyboardShouldPersistTaps="handled"
          bounces={false}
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
            <Texto variante="seccion">{TITULOS[paso]}</Texto>
            {faltanVariables.length > 0 && (
              <MensajeError>Falta configurar: {faltanVariables.join(', ')}</MensajeError>
            )}
            {paso === 'recuperar' && (
              <Texto tenue>Te mandamos un código por mail para elegir una contraseña nueva.</Texto>
            )}
            {pideCodigo ? (
              <Texto tenue>
                {paso === 'confirmar'
                  ? `Mandamos un código a ${mail}. Si ya tenías cuenta con ese email, no te va a llegar: iniciá sesión o recuperá la contraseña.`
                  : `Si ${mail} tiene una cuenta, le llegó un código.`}{' '}
                Revisá también el correo no deseado.
              </Texto>
            ) : (
              <CampoTexto
                etiqueta="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                placeholder="tu@email.com"
              />
            )}
            {pideCodigo && (
              <CampoTexto
                etiqueta="Código"
                value={codigo}
                onChangeText={(v) => setCodigo(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={10}
                placeholder="123456"
                onSubmitEditing={paso === 'confirmar' ? enviar : undefined}
              />
            )}
            {pideClave && (
              <CampoTexto
                etiqueta={
                  paso === 'ingresar' ? 'Contraseña' : 'Contraseña nueva (8 caracteres o más)'
                }
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={paso === 'ingresar' ? 'current-password' : 'new-password'}
                onSubmitEditing={enviar}
              />
            )}
            <MensajeError>{error}</MensajeError>
            {!!aviso && <Texto tenue>{aviso}</Texto>}
            <Boton
              titulo={BOTONES[paso][enviando ? 1 : 0]}
              onPress={enviar}
              desactivado={enviando}
            />
            {conGoogle && (paso === 'ingresar' || paso === 'crear') && (
              <BotonGoogle
                onPress={() => intentar(auth.ingresarConGoogle)}
                desactivado={enviando}
              />
            )}
            <View>
              {paso === 'ingresar' ? (
                <>
                  <Enlace titulo="Crear una cuenta" onPress={() => ir('crear')} />
                  <Enlace titulo="Olvidé mi contraseña" onPress={() => ir('recuperar')} />
                </>
              ) : (
                <>
                  {pideCodigo && <Enlace titulo="Mandar otro código" onPress={reenviar} />}
                  <Enlace titulo="Volver a iniciar sesión" onPress={() => ir('ingresar')} />
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
