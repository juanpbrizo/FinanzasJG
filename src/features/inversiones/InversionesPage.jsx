import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Calculator, Plus } from 'lucide-react'
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { formatTasa, totalInvertido } from '@finanzasjg/core/inversiones/calcular'
import { useFondosInversionPorConvertir, useInversiones } from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import Toast from '../../components/ui/Toast'
import AportesPendientesInversion from './components/AportesPendientesInversion'
import ConvertirFondosInversion from './components/ConvertirFondosInversion'
import FormularioInversion from './components/FormularioInversion'
import MoverPlataInversion from './components/MoverPlataInversion'

function TarjetaInversion({ inversion }) {
  return (
    <Link
      to={`/inversiones/${inversion.id}`}
      className="block space-y-1 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
    >
      <h2 className="font-semibold text-slate-900">{inversion.nombre}</h2>
      <p className="text-xl font-bold text-slate-900">
        {formatEnMoneda(inversion.moneda, inversion.capital)}
      </p>
      <p className="text-sm text-slate-600">
        TNA estimada {formatTasa(inversion.tna)}
        {inversion.aporteAutomatico !== null &&
          ` · ${formatEnMoneda(inversion.moneda, inversion.aporteAutomatico)} por mes`}
      </p>
      <p className="text-xs text-slate-500">
        {inversion.fechaAjuste
          ? `Ajustada el ${formatDate(inversion.fechaAjuste)}`
          : 'Ajustá el capital para ver cuánto rinde de verdad'}
      </p>
    </Link>
  )
}

/** Inversiones: cada una con su capital, su TNA y su proyección. */
export default function InversionesPage() {
  const periodo = periodoActual()
  const navigate = useNavigate()
  // El simulador manda acá los datos de la inversión a crear.
  const { state } = useLocation()
  const { data: inversiones, isLoading, error } = useInversiones()
  const { data: porConvertir } = useFondosInversionPorConvertir()
  const { data: periodoData } = usePeriodo(periodo)
  const [modal, setModal] = useState(
    state?.simulada ? { tipo: 'nueva', simulada: state.simulada } : null,
  )
  const [toast, setToast] = useState(null)

  if (isLoading) return <Spinner />
  if (error) {
    return (
      <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
        No se pudieron cargar las inversiones: {error.message}
      </div>
    )
  }

  const cerrar = () => {
    setModal(null)
    if (state) navigate('.', { replace: true, state: null })
  }
  const listo = (message) => {
    cerrar()
    setToast({ variant: 'success', message })
  }
  const puedeMover = Boolean(periodoData) && periodoData.estado !== 'cerrado'
  const total = totalInvertido(inversiones)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Inversiones</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => navigate('/inversiones/simulador')}>
            <Calculator className="h-4 w-4" />
            Simular
          </Button>
          <Button onClick={() => setModal({ tipo: 'nueva' })}>
            <Plus className="h-4 w-4" />
            Nueva inversión
          </Button>
        </div>
      </div>

      {porConvertir?.length > 0 && (
        <ConvertirFondosInversion
          key={porConvertir.map((f) => `${f.plantilla_id}:${f.saldo}`).join()}
          fondos={porConvertir}
          onListo={listo}
        />
      )}

      {puedeMover && (
        <AportesPendientesInversion
          periodoId={periodoData.id}
          onInvertir={(inversion, monto) =>
            setModal({ tipo: 'mover', inversionId: inversion.id, monto })
          }
        />
      )}

      {inversiones.length === 0 ? (
        <div className="rounded-lg bg-slate-50 p-6 text-sm text-slate-600">
          Cargá cada inversión con la TNA que esperás y mirá cuánto podría crecer en 5, 10 o 50
          años. Cuando ajustás el capital, la app te dice cuánto rindió de verdad. Si todavía estás
          pensándolo, probá primero en el simulador.
        </div>
      ) : (
        <>
          <div className="space-y-2 rounded-lg bg-slate-900 p-4 text-white">
            <div className="flex flex-wrap gap-6">
              {(total.ARS > 0 || total.USD === 0) && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-300">
                    Invertido en pesos
                  </p>
                  <p className="text-2xl font-bold">{formatCurrency(total.ARS)}</p>
                </div>
              )}
              {total.USD > 0 && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-300">
                    Invertido en dólares
                  </p>
                  <p className="text-2xl font-bold">{formatUsd(total.USD)}</p>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-300">
              Si también cargaste esta plata como una cuenta, no la sumes dos veces.
            </p>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {inversiones.map((i) => (
              <TarjetaInversion key={i.id} inversion={i} />
            ))}
          </div>
        </>
      )}

      {modal?.tipo === 'nueva' && (
        <Modal isOpen onClose={cerrar} title="Nueva inversión">
          <FormularioInversion
            simulada={modal.simulada}
            onListo={(message, id, porInvertir) => {
              listo(message)
              if (!(porInvertir > 0)) return
              if (puedeMover) setModal({ tipo: 'mover', inversionId: id, monto: porInvertir })
              else
                setToast({
                  variant: 'success',
                  message: `${message}. Para poner la plata, primero armá ${formatMonthLabel(periodo)}`,
                })
            }}
          />
        </Modal>
      )}
      {modal?.tipo === 'mover' && (
        <Modal isOpen onClose={cerrar} title="Invertir">
          <MoverPlataInversion
            periodoId={periodoData.id}
            sentido="invertir"
            inversionId={modal.inversionId}
            montoInicial={modal.monto}
            onListo={listo}
            onCancelar={cerrar}
          />
        </Modal>
      )}
      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </div>
  )
}
