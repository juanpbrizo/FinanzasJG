import { useState } from 'react'
import { Redirect } from 'expo-router'
import { CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { tieneClave } from '../lib/regresoGoogle'

/** Lo que escribe quien entra con Google, que no tiene contraseña. */
const PALABRA = 'BORRAR'

export default function PantallaBorrarCuenta() {
  const { session, borrarCuenta } = useAuth()
  const [texto, setTexto] = useState('')
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Tambien es la salida cuando la cuenta ya se borro.
  if (!session) return <Redirect href="/login" />

  const conClave = tieneClave(session.user)

  const borrar = async () => {
    setError(null)
    if (conClave && !texto) return setError('Escribí tu contraseña para confirmar.')
    if (!conClave && texto.trim().toUpperCase() !== PALABRA)
      return setError(`Escribí ${PALABRA} para confirmar.`)
    const ok = await confirmar(
      'Borrar mi cuenta',
      'Se borran la cuenta y todos sus datos. No se puede deshacer.',
      'Borrar todo',
    )
    if (!ok) return
    setBorrando(true)
    try {
      await borrarCuenta(conClave ? texto : null)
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
        etiqueta={conClave ? 'Tu contraseña' : `Escribí ${PALABRA} para confirmar`}
        value={texto}
        onChangeText={setTexto}
        secureTextEntry={conClave}
        autoCapitalize={conClave ? 'none' : 'characters'}
        autoComplete={conClave ? 'current-password' : 'off'}
      />
    </Formulario>
  )
}
