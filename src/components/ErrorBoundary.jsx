import { Component } from 'react'
import { captureException } from '@sentry/react'

/**
 * Si una pantalla falla al dibujarse, muestra un aviso con opcion de recargar
 * en vez de dejar la pagina en blanco.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[app] Error al dibujar la pantalla:', error, info?.componentStack)
    // Sin DSN configurado, Sentry ignora la llamada.
    captureException(error, {
      contexts: { react: { componentStack: info?.componentStack } },
    })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h1 className="text-lg font-semibold text-slate-900">Algo salió mal</h1>
          <p className="mt-2 text-sm text-slate-600">
            La pantalla no se pudo mostrar. Tus datos no se perdieron.
          </p>
          <p className="mt-2 break-words text-xs text-slate-500">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Recargar
          </button>
        </div>
      </div>
    )
  }
}
