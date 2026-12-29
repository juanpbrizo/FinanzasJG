import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes as RoutesBase } from 'react-router-dom'
import { withSentryReactRouterV7Routing } from '@sentry/react'
import AppLayout from './components/AppLayout'
import NotFoundPage from './components/NotFoundPage'
import Spinner from './components/ui/Spinner'
import LoginPage from './features/auth/LoginPage'
import NuevaPasswordPage from './features/auth/NuevaPasswordPage'
import { useAuth } from './features/auth/useAuth'
import ProtectedRoute from './features/auth/ProtectedRoute'
import { periodoActual } from '@finanzasjg/core/formatters'

// Cada pagina se descarga recien cuando se visita: el dashboard (con Recharts)
// ya no pesa en la carga inicial, lo que importa sobre todo en el celular.
// Con Sentry activo, cada cambio de pantalla se mide como una transaccion.
const Routes = withSentryReactRouterV7Routing(RoutesBase)

const DashboardAnalyticsPage = lazy(() => import('./features/dashboard/DashboardAnalyticsPage'))
const MesPage = lazy(() => import('./features/presupuesto/MesPage'))
const TarjetasPage = lazy(() => import('./features/tarjetas/TarjetasPage'))
const ServiciosPage = lazy(() => import('./features/servicios/ServiciosPage'))
const MovimientosPage = lazy(() => import('./features/movimientos/MovimientosPage'))
const ImportarPage = lazy(() => import('./features/importar/ImportarPage'))
const CuentasPage = lazy(() => import('./features/cuentas/CuentasPage'))
const AhorroPage = lazy(() => import('./features/ahorro/AhorroPage'))
const DeudasPage = lazy(() => import('./features/deudas/DeudasPage'))
const InversionesPage = lazy(() => import('./features/inversiones/InversionesPage'))
const InversionPage = lazy(() => import('./features/inversiones/InversionPage'))
const SimuladorPage = lazy(() => import('./features/inversiones/SimuladorPage'))
const IngresosPage = lazy(() => import('./features/ingresos/IngresosPage'))
const ConfiguracionPage = lazy(() => import('./features/configuracion/ConfiguracionPage'))

function Pagina({ children }) {
  return <Suspense fallback={<Spinner />}>{children}</Suspense>
}

export default function AppRoutes() {
  const { session, loading, recuperando } = useAuth()

  // Desde el mail de recuperacion: primero se elige la contraseña nueva.
  if (recuperando && loading) return <Spinner />
  if (recuperando && session) return <NuevaPasswordPage />

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to={`/analytics/${periodoActual()}`} replace />} />
          <Route
            path="analytics/:periodo?"
            element={
              <Pagina>
                <DashboardAnalyticsPage />
              </Pagina>
            }
          />
          <Route
            path="mes/:periodo"
            element={
              <Pagina>
                <MesPage />
              </Pagina>
            }
          />
          <Route
            path="movimientos"
            element={
              <Pagina>
                <MovimientosPage />
              </Pagina>
            }
          />
          <Route
            path="ingresos"
            element={
              <Pagina>
                <IngresosPage />
              </Pagina>
            }
          />
          <Route
            path="tarjetas"
            element={
              <Pagina>
                <TarjetasPage />
              </Pagina>
            }
          />
          <Route
            path="servicios"
            element={
              <Pagina>
                <ServiciosPage />
              </Pagina>
            }
          />
          {/* Direccion anterior de la lista. */}
          <Route path="suscripciones" element={<Navigate to="/servicios" replace />} />
          <Route
            path="importar/:periodo"
            element={
              <Pagina>
                <ImportarPage />
              </Pagina>
            }
          />
          <Route
            path="cuentas"
            element={
              <Pagina>
                <CuentasPage />
              </Pagina>
            }
          />
          <Route
            path="ahorro"
            element={
              <Pagina>
                <AhorroPage />
              </Pagina>
            }
          />
          <Route
            path="deudas"
            element={
              <Pagina>
                <DeudasPage />
              </Pagina>
            }
          />
          <Route
            path="inversiones"
            element={
              <Pagina>
                <InversionesPage />
              </Pagina>
            }
          />
          <Route
            path="inversiones/simulador"
            element={
              <Pagina>
                <SimuladorPage />
              </Pagina>
            }
          />
          <Route
            path="inversiones/:id"
            element={
              <Pagina>
                <InversionPage />
              </Pagina>
            }
          />
          <Route
            path="configuracion"
            element={
              <Pagina>
                <ConfiguracionPage />
              </Pagina>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
