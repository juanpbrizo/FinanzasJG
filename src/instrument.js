import { useEffect } from 'react'
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import { init, reactRouterV7BrowserTracingIntegration } from '@sentry/react'

/**
 * Monitoreo de errores con Sentry. Se importa PRIMERO en main.jsx.
 *
 * Sin VITE_SENTRY_DSN (desarrollo sin configurar, pruebas) no se inicia nada.
 *
 * Privacidad: es una app de finanzas, asi que no se manda nada personal.
 * - sendDefaultPii en false: sin IP ni datos del usuario.
 * - Session Replay tapa todo el texto, los campos y las imagenes (default).
 * - A las URLs de Supabase en las migas de pan se les borra la consulta,
 *   que puede llevar descripciones o montos (por ejemplo una busqueda).
 */
const dsn = import.meta.env.VITE_SENTRY_DSN
const esProduccion = import.meta.env.PROD

function sinConsulta(url) {
  if (typeof url !== 'string') return url
  const i = url.indexOf('?')
  return i === -1 ? url : `${url.slice(0, i)}?[filtrado]`
}

export const sentryActivo = Boolean(dsn)

if (sentryActivo) {
  init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
    sendDefaultPii: false,
    integrations: [
      // Rendimiento por pantalla (React Router v7).
      reactRouterV7BrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
    ],
    // Local se mide todo para poder ver las trazas al probar; en produccion, el 10 %.
    tracesSampleRate: esProduccion ? 0.1 : 1.0,
    // No se agregan cabeceras de traza a Supabase: su CORS no las acepta.
    tracePropagationTargets: [],
    // Replays: solo de las sesiones con error.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    enableLogs: true,
    beforeBreadcrumb(miga) {
      if ((miga.category === 'fetch' || miga.category === 'xhr') && miga.data?.url) {
        miga.data.url = sinConsulta(miga.data.url)
      }
      if (miga.category === 'navigation') {
        // Las rutas no llevan datos sensibles; se dejan como estan.
        return miga
      }
      if (miga.category === 'ui.input') return null
      return miga
    },
    beforeSend(evento) {
      if (evento.request?.url) evento.request.url = sinConsulta(evento.request.url)
      return evento
    },
  })
  // Replay en un archivo aparte, cuando la app ya arranco.
  import('./sentryReplay')
}

