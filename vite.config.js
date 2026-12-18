import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Sube los source maps a Sentry para que los errores de produccion se lean
    // con el codigo original. Solo actua si hay SENTRY_AUTH_TOKEN (en CI); los
    // mapas se suben y se borran de dist/, asi que no quedan publicos.
    // Tiene que ir despues de los demas plugins.
    sentryVitePlugin({
      org: 'juan-yc',
      project: 'finanzasjg-web',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: process.env.VITE_SENTRY_RELEASE },
      telemetry: false,
      disable: !process.env.SENTRY_AUTH_TOKEN,
    }),
  ],
  base: '/FinanzasJG/',
  test: {
    // Las pruebas de punta a punta (e2e/) las corre Playwright, no Vitest.
    exclude: ['**/node_modules/**', 'e2e/**'],
  },
})
