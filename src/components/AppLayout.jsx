import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  CreditCard,
  HandCoins,
  Menu,
  PiggyBank,
  Repeat,
  Search,
  Settings,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import Button from './ui/Button'
import Modal from './ui/Modal'
import BotonTema from './BotonTema'
import GastoRapidoButton from './GastoRapidoButton'
import { useAuth } from '../features/auth/useAuth'
import { periodoActual } from '@finanzasjg/core/formatters'

// Se arma en cada render: si la app queda abierta al cambiar de mes,
// "Mes" y "Analítica" apuntan al mes nuevo.
// `abajo`: va en la barra del celular; el resto se abre desde "Más".
function links() {
  const periodo = periodoActual()
  return [
    { to: `/analytics/${periodo}`, label: 'Analítica', Icono: BarChart3 },
    { to: `/mes/${periodo}`, label: 'Mes', Icono: CalendarDays, abajo: true },
    { to: '/ingresos', label: 'Ingresos', Icono: TrendingUp },
    { to: '/movimientos', label: 'Movimientos', corto: 'Buscar', Icono: Search, abajo: true },
    { to: '/cuentas', label: 'Cuentas', Icono: Wallet, abajo: true },
    { to: '/ahorro', label: 'Ahorro', Icono: PiggyBank },
    { to: '/inversiones', label: 'Inversiones', Icono: TrendingUp },
    { to: '/deudas', label: 'Deudas', Icono: HandCoins },
    { to: '/tarjetas', label: 'Tarjetas', Icono: CreditCard, abajo: true },
    { to: '/servicios', label: 'Servicios', Icono: Repeat },
    { to: '/configuracion', label: 'Configuración', Icono: Settings },
  ]
}

function linkClass({ isActive }) {
  return `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
  }`
}

function linkClassMobile({ isActive }) {
  return `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium transition-colors ${
    isActive ? 'text-slate-900' : 'text-slate-500'
  }`
}

export default function AppLayout() {
  const { user, signOut } = useAuth()
  const LINKS = links()
  const { pathname } = useLocation()
  const [masAbierto, setMasAbierto] = useState(false)
  const enMas = LINKS.filter((l) => !l.abajo)
  const estaEnMas = enMas.some((l) => pathname.startsWith(l.to.replace(/\/\d{4}-\d{2}.*$/, '')))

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
        <div className="flex px-0.5 py-1">
          {LINKS.filter((l) => l.abajo).map(({ to, label, corto, Icono }) => (
            <NavLink key={to} to={to} className={linkClassMobile} aria-label={label}>
              <Icono className="h-5 w-5" aria-hidden="true" />
              <span className="w-full truncate text-center">{corto ?? label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            aria-haspopup="dialog"
            className={linkClassMobile({ isActive: estaEnMas })}
            onClick={() => setMasAbierto(true)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>Más</span>
          </button>
        </div>
      </nav>

      <Modal isOpen={masAbierto} onClose={() => setMasAbierto(false)} title="Más secciones">
        <nav aria-label="Más secciones" className="grid grid-cols-2 gap-2">
          {enMas.map(({ to, label, Icono }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMasAbierto(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ring-1 ring-inset ring-slate-200 ${
                  isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`
              }
            >
              <Icono className="h-5 w-5 shrink-0" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </Modal>
    </div>
  )
}
