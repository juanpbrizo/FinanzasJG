import { useState } from 'react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import { useAuth } from './useAuth'

export const LARGO_MINIMO = 8

/** Pantalla a la que se llega desde el mail de recuperacion. */
export default function NuevaPasswordPage() {
  const { actualizarPassword } = useAuth()
  const [password, setPassword] = useState('')
  const [repetida, setRepetida] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)
    if (password.length < LARGO_MINIMO) {
      setError(`La contraseña tiene que tener al menos ${LARGO_MINIMO} caracteres.`)
      return
    }
    if (password !== repetida) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setEnviando(true)
    try {
      await actualizarPassword(password)
    } catch (err) {
      setError(err.message)
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-xl font-semibold text-slate-900">Nueva contraseña</h1>
        <p className="mt-1 text-sm text-slate-600">Elegí una contraseña nueva para tu cuenta.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Input
            id="nueva-password"
            type="password"
            label="Contraseña nueva"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={enviando}
          />
          <Input
            id="repetir-password"
            type="password"
            label="Repetila"
            autoComplete="new-password"
            required
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
            disabled={enviando}
          />
          {error && (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando ? 'Guardando...' : 'Guardar contraseña'}
          </Button>
        </form>
      </div>
    </div>
  )
}
