import * as Sentry from '@sentry/react-native'
import Constants from 'expo-constants'
import * as Application from 'expo-application'

/**
 * Monitoreo de errores con Sentry en el telefono. Se importa PRIMERO en el
 * _layout raiz para capturar errores desde el arranque.
 *
 * Sin EXPO_PUBLIC_SENTRY_DSN (Expo Go sin configurar, pruebas) no se inicia nada.
 *
 * Privacidad, igual que en la web: es una app de finanzas.
 * - sendDefaultPii en false: sin IP ni datos del usuario.
 * - Sin Session Replay ni capturas de pantalla.
 * - A las URLs de Supabase en las migas de pan se les borra la consulta,
 *   que puede llevar descripciones o montos.
 */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim() || undefined

export const sentryActivo = Boolean(dsn)

function sinConsulta(url: unknown) {
  if (typeof url !== 'string') return url
  const i = url.indexOf('?')
  return i === -1 ? url : `${url.slice(0, i)}?[filtrado]`
}

if (sentryActivo) {
  const version = Constants.expoConfig?.version ?? '0.0.0'
  Sentry.init({
    dsn,
    environment: __DEV__
      ? 'development'
      : (process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ?? 'production'),
    release: `finanzasjg-mobile@${version}+${Application.nativeBuildVersion ?? '0'}`,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: __DEV__ ? 1.0 : 0.1,
    // No se agregan cabeceras de traza a Supabase.
    tracePropagationTargets: [],
    beforeBreadcrumb(miga) {
      if ((miga.category === 'fetch' || miga.category === 'xhr') && miga.data?.url) {
        miga.data.url = sinConsulta(miga.data.url)
      }
      // Lo que se escribe en los campos (montos, descripciones) no se manda.
      if (miga.category === 'ui.input' || miga.category === 'touch') return null
      return miga
    },
    beforeSend(evento) {
      if (evento.request?.url) evento.request.url = sinConsulta(evento.request.url) as string
      return evento
    },
  })
}

/** Envuelve la app raiz: atrapa errores de React y mide el arranque. */
export const envolverConSentry = (Componente: () => React.JSX.Element) =>
  sentryActivo ? Sentry.wrap(Componente) : Componente
