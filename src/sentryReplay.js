import { addIntegration, replayIntegration } from '@sentry/react'

/**
 * Session Replay se carga aparte (unos 80 kB) para no demorar el arranque.
 * Tapa todo el texto, los campos y las imagenes: no se ve ningun monto.
 */
addIntegration(replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true }))
