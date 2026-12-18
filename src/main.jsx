// Sentry va primero para capturar errores desde el arranque.
import './instrument'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { HashRouter } from 'react-router-dom'

import './index.css'
import './tema-oscuro.css'
import { isSupabaseConfigured } from './lib/supabase'
import { queryClient } from './lib/queryClient'
import EnvErrorScreen from './components/EnvErrorScreen'
import ErrorBoundary from './components/ErrorBoundary'
import AuthProvider from './features/auth/AuthProvider'
import AppRoutes from './routes'
import ConfirmProvider from './components/ui/ConfirmProvider'

const root = createRoot(document.getElementById('root'))

// Fail fast: sin credenciales validas no se monta ningun proveedor.
if (!isSupabaseConfigured) {
  root.render(
    <StrictMode>
      <EnvErrorScreen />
    </StrictMode>,
  )
} else {
  root.render(
    <StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ConfirmProvider>
              <HashRouter>
                <AppRoutes />
              </HashRouter>
            </ConfirmProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  )
}
