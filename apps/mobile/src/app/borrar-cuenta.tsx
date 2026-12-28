import { useState } from 'react'
import { Redirect } from 'expo-router'
import { CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'

export default function PantallaBorrarCuenta() {
  const { session, borrarCuenta } = useAuth()
  const [password, setPassword] = useState('')
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Tambien es la salida cuando la cuenta ya se borro.
  if (!session) return <Redirect href="/login" />

  const borrar = async () => {
    setError(null)
    if (!password) return setError('Escribí tu contraseña para confirmar.')
    const ok = await confirmar(
      'Borrar mi cuenta',
      'Se borran la cuenta y todos sus datos. No se puede deshacer.',
      'Borrar todo',
    )
    if (!ok) return
    setBorrando(true)
    try {
      await borrarCuenta(password)
    } catch (e) {
      setError((e as Error).message)
      setBorrando(false)
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={borrando ? 'Borrando…' : 'Borrar mi cuenta para siempre'}
            variante="peligro"
            desactivado={borrando}
            onPress={borrar}
          />
        </>
      }
    >
      <Tarjeta>
        <Texto variante="subtitulo">Qué se borra</Texto>
        <Texto tenue>
          Tu usuario {session.user.email} y todo lo que cargaste: meses, gastos, ingresos, tarjetas,
          cuotas, cuentas y metas. No se puede deshacer.
        </Texto>
        <Texto tenue>Si querés guardar algo, volvé y descargá antes una copia.</Texto>
      </Tarjeta>
      <CampoTexto
        etiqueta="Tu contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
      />
    </Formulario>
  )
}
