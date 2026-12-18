import { defineConfig, devices } from '@playwright/test'
import { URL_SUPABASE } from './e2e/supabaseFalso.js'

// Pruebas de punta a punta: la app compilada contra un Supabase falso
// (ver e2e/supabaseFalso.js). Correr con `npm run test:e2e`.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/FinanzasJG/',
    trace: 'off',
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx vite build --mode e2e && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/FinanzasJG/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: URL_SUPABASE,
      VITE_SUPABASE_ANON_KEY: 'clave-falsa',
    },
  },
})
