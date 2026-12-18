import { useState } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Modal from './ui/Modal'
import Toast from './ui/Toast'
import CreateGastoModal from '../features/presupuesto/components/CreateGastoModal'
import { useCrearGasto, useFondosMensuales, usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { esPeriodoValido, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { leerUltimoGasto, resolverUltimoGasto } from '../lib/preferencias'

/**
 * Boton "+" para cargar un gasto desde cualquier pantalla.
 * En la pantalla de un mes usa ese mes; en el resto, el mes en curso.
 * Propone el ultimo fondo, categoria y medio de pago usados.
 */
export default function GastoRapidoButton() {
  const matchMes = useMatch('/mes/:periodo')
  const periodoRuta = matchMes?.params.periodo
  const periodo = esPeriodoValido(periodoRuta) ? periodoRuta : periodoActual()

  const [abierto, setAbierto] = useState(false)
  const [aperturas, setAperturas] = useState(0)
  const [toast, setToast] = useState(null)

  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const { data: fondos } = useFondosMensuales(periodoData?.id)
  const crearGasto = useCrearGasto()

  const cerrado = periodoData?.estado === 'cerrado'

  const abrir = () => {
    setAperturas((n) => n + 1)
    setAbierto(true)
  }

  const handleSubmit = async (gasto) => {
    try {
      await crearGasto.mutateAsync(gasto)
      setAbierto(false)
      setToast({ variant: 'success', message: 'Gasto registrado' })
      return true
    } catch (error) {
      setToast({ variant: 'error', message: error?.message ?? 'No se pudo registrar el gasto' })
      return false
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        disabled={cargandoPeriodo || cerrado}
        aria-label="Cargar gasto"
        title={cerrado ? 'El mes está cerrado' : 'Cargar gasto'}
        className="fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-50 sm:bottom-6 sm:right-6"
      >
        <Plus className="h-6 w-6" />
      </button>

      {abierto && !periodoData && (
        <Modal isOpen onClose={() => setAbierto(false)} title="Mes sin inicializar">
          <p className="text-sm text-slate-600">
            {formatMonthLabel(periodo)} todavía no está inicializado. Inicializalo para poder cargar
            gastos.
          </p>
          <Link
            to={`/mes/${periodo}`}
            onClick={() => setAbierto(false)}
            className="mt-4 inline-flex rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Ir al mes
          </Link>
        </Modal>
      )}

      {periodoData && (
        <CreateGastoModal
          key={`${periodoData.id}-${aperturas}`}
          isOpen={abierto}
          onClose={() => setAbierto(false)}
          onSubmit={handleSubmit}
          fondos={fondos}
          isLoading={crearGasto.isPending}
          defaults={resolverUltimoGasto(fondos, leerUltimoGasto())}
        />
      )}

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </>
  )
}
