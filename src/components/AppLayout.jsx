import { NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  CreditCard,
  HandCoins,
  PiggyBank,
  Repeat,
  Search,
  Settings,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import Button from './ui/Button'
import BotonTema from './BotonTema'
import GastoRapidoButton from './GastoRapidoButton'
import { useAuth } from '../features/auth/useAuth'
import { periodoActual } from '@finanzasjg/core/formatters'

// Se arma en cada render: si la app queda abierta al cambiar de mes,
// "Mes" y "Analítica" apuntan al mes nuevo.
function links() {
  const periodo = periodoActual()
  return [
    { to: `/analytics/${periodo}`, label: 'Analítica', corto: 'Análisis', Icono: BarChart3 },
    { to: `/mes/${periodo}`, label: 'Mes', corto: 'Mes', Icono: CalendarDays },
    // En el celular no entra otra pestaña: se llega desde Analítica y desde Mes.
    { to: '/ingresos', label: 'Ingresos', Icono: TrendingUp, soloEscritorio: true },
    { to: '/movimientos', label: 'Movimientos', corto: 'Buscar', Icono: Search },
    { to: '/cuentas', label: 'Cuentas', corto: 'Cuentas', Icono: Wallet },
    { to: '/ahorro', label: 'Ahorro', corto: 'Ahorro', Icono: PiggyBank },
    { to: '/inversiones', label: 'Inversiones', corto: 'Invertir', Icono: TrendingUp },
    { to: '/deudas', label: 'Deudas', corto: 'Deudas', Icono: HandCoins },
    { to: '/tarjetas', label: 'Tarjetas', corto: 'Tarjetas', Icono: CreditCard },
    { to: '/servicios', label: 'Servicios', corto: 'Servicios', Icono: Repeat },
    { to: '/configuracion', label: 'Configuración', corto: 'Ajustes', Icono: Settings },
  ]
}

function linkClass({ isActive }) {
  return `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
  }`
}

function linkClassMobile({ isActive }) {
  return `flex min-w-[2.6rem] flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium transition-colors ${
    isActive ? 'text-slate-900' : 'text-slate-500'
  }`
}

export default function AppLayout() {
  const { user, signOut } = useAuth()
  const LINKS = links()

  return (
    <div className="min-h-screen bg-slate-100 pb-20 sm:pb-0">
      {/* Header Desktop */}
      <header className="hidden sm:block border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 sm:px-6 py-3">
          <span className="font-semibold text-slate-900">FinanzasJG</span>
          <nav className="flex flex-1 flex-wrap gap-1">
            {LINKS.map(({ to, label }) => (
              <NavLink key={to} to={to} className={linkClass}>
                {label}
              </NavLink>
            ))}
          </nav>
          <span className="text-sm text-slate-500">{user?.email}</span>
          <BotonTema />
          <Button variant="secondary" onClick={() => signOut()}>
            Salir
          </Button>
        </div>
      </header>

      {/* Header Mobile */}
      <header className="sm:hidden border-b border-slate-200 bg-white sticky top-0 z-30">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="font-semibold text-slate-900">FinanzasJG</span>
          <div className="flex items-center gap-2">
            <BotonTema />
            <Button variant="secondary" size="sm" onClick={() => signOut()}>
              Salir
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <GastoRapidoButton />

      {/* Bottom Navigation Mobile */}
      <nav
        aria-label="Navegación principal"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex overflow-x-auto px-0.5 py-1">
          {LINKS.filter((l) => !l.soloEscritorio).map(({ to, label, corto, Icono }) => (
            <NavLink key={to} to={to} className={linkClassMobile} aria-label={label}>
              <Icono className="h-5 w-5" aria-hidden="true" />
              <span className="w-full truncate text-center">{corto}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
