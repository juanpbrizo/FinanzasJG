import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { estadoDeuda, fondosSinDeuda, totalDeudas } from '@finanzasjg/core/deudas/calcular'
import { useBorrarPagoDeuda, useDeudas, useMovimientosDeuda } from '@finanzasjg/core/deudas/hooks'
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { formatEnMoneda, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { useFondosPlantilla, usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import Button from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import Modal from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import Toast from '../../components/ui/Toast'
import CorregirSaldo from './components/CorregirSaldo'
import FormularioDeuda from './components/FormularioDeuda'
import PagarDeuda from './components/PagarDeuda'

function Movimientos({ deuda, onError }) {
  const confirm = useConfirm()
  const { data, isLoading, error } = useMovimientosDeuda(deuda.id)
  const borrar = useBorrarPagoDeuda()
  if (isLoading) return <p className="text-sm text-slate-500">Cargando...</p>
  if (error) return <p className="text-sm text-red-700">{error.message}</p>
  if (!data.length) return <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>

  const deshacer = async (m) => {
    const ok = await confirm({
      titulo: 'Borrar pago',
      mensaje: `La deuda sube ${formatEnMoneda(deuda.moneda, -m.monto)} y la plata vuelve a donde estaba.`,
      textoConfirmar: 'Borrar',
      peligro: true,
    })
    if (ok) borrar.mutate(m.id, { onError })
  }

  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {data.map((m) => (
        <li key={m.id} className="flex items-start justify-between gap-3 py-2">
          <span className="min-w-0 text-slate-800">
            {m.titulo}
            <span className="ml-2 text-xs text-slate-500">{formatDate(m.fecha)}</span>
            {m.pesos !== null && (
              <span className="block text-xs text-slate-500">{formatCurrency(m.pesos)}</span>
            )}
            {m.nota && <span className="block text-xs text-slate-500">{m.nota}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className={m.monto < 0 ? 'text-emerald-700' : 'text-red-700'}>
              {m.monto < 0 ? '−' : '+'}
              {formatEnMoneda(deuda.moneda, Math.abs(m.monto))}
            </span>
            {m.sePuedeBorrar && (
              <button
                type="button"
                onClick={() => deshacer(m)}
                disabled={borrar.isPending}
                className="text-xs text-slate-500 underline hover:text-slate-900"
              >
                Borrar
              </button>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

function TarjetaDeuda({ deuda, puedePagar, onPagar, onCorregir, onEditar, onError }) {
  const [abierta, setAbierta] = useState(false)
  const { porcentaje, saldada, detalle } = estadoDeuda(deuda)
  return (
    <article className="space-y-3 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{deuda.nombre}</h2>
        <button
          type="button"
          onClick={onEditar}
          aria-label={`Editar ${deuda.nombre}`}
          className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
        >
          Editar
        </button>
      </div>
      <p className="text-sm text-slate-600">
        Debés{' '}
        <span className="text-xl font-bold text-slate-900">
          {formatEnMoneda(deuda.moneda, deuda.saldo)}
        </span>
      </p>
      <div
        role="progressbar"
        aria-label={`Pagado de ${deuda.nombre}`}
        aria-valuenow={Math.floor(porcentaje)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full ${saldada ? 'bg-emerald-500' : 'bg-slate-900'}`}
          style={{ width: `${porcentaje}%` }}
        />
      </div>
      <p className="text-sm text-slate-600">
        {!saldada && deuda.pagado > 0 && `${Math.floor(porcentaje)} % · `}
        {detalle}
      </p>
      <div className="flex flex-wrap gap-2">
        {!saldada && (
          <Button size="sm" onClick={onPagar} disabled={!puedePagar}>
            Pagar
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={onCorregir}>
          Corregir saldo
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setAbierta((a) => !a)}
          aria-expanded={abierta}
        >
          Movimientos
          {abierta ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>
      {abierta && <Movimientos deuda={deuda} onError={onError} />}
    </article>
  )
}

const TITULOS = {
  nueva: 'Nueva deuda',
  editar: 'Editar deuda',
  corregir: 'Corregir saldo',
  pagar: 'Pagar una deuda',
}

/** Deudas: cuánto se debe y cuánto se pagó. */
export default function DeudasPage() {
  const periodo = periodoActual()
  const { data: deudas, isLoading, error } = useDeudas()
  const { data: plantilla } = useFondosPlantilla()
  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)

  if (isLoading) return <Spinner />
  if (error) {
    return (
      <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
        No se pudieron cargar las deudas: {error.message}
      </div>
    )
  }

  const cerrar = () => setModal(null)
  const listo = (message) => {
    setModal(null)
    setToast({ variant: 'success', message })
  }
  const puedePagar = Boolean(periodoData) && periodoData.estado !== 'cerrado'
  const total = totalDeudas(deudas)
  const hayDolares = deudas.some((d) => d.moneda === 'USD')
  const sinMonto = fondosSinDeuda(plantilla, deudas)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Deudas</h1>
        <Button onClick={() => setModal({ tipo: 'nueva' })}>
          <Plus className="h-4 w-4" />
          Nueva deuda
        </Button>
      </div>

      {sinMonto.map((f) => (
        <div
          key={f.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900"
        >
          <p>
            Tenés el fondo de deuda «{f.nombre}». Decí cuánto debés para que baje con cada pago.
          </p>
          <Button size="sm" onClick={() => setModal({ tipo: 'nueva', fondo: f })}>
            Cargar cuánto debo
          </Button>
        </div>
      ))}

      {deudas.length > 0 && !cargandoPeriodo && !puedePagar && (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          {periodoData
            ? `${formatMonthLabel(periodo)} está cerrado: reabrilo para registrar pagos.`
            : `Todavía no armaste ${formatMonthLabel(periodo)}: hacelo para registrar pagos.`}{' '}
          <Link to={`/mes/${periodo}`} className="font-medium underline">
            Ir al mes
          </Link>
        </p>
      )}

      {deudas.length === 0 ? (
        <div className="rounded-lg bg-slate-50 p-6 text-sm text-slate-600">
          Cargá lo que debés, en pesos o en dólares, por ejemplo un préstamo o plata que te
          prestaron. Cada pago baja la deuda y se descuenta de lo disponible del mes. Las cuotas de
          tus tarjetas ya están en Tarjetas.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-6 rounded-lg bg-slate-900 p-4 text-white">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-300">Debés en pesos</p>
              <p className="text-2xl font-bold">{formatCurrency(total.ARS)}</p>
            </div>
            {hayDolares && (
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-300">Debés en dólares</p>
                <p className="text-2xl font-bold">{formatUsd(total.USD)}</p>
              </div>
            )}
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {deudas.map((d) => (
              <TarjetaDeuda
                key={d.id}
                deuda={d}
                puedePagar={puedePagar}
                onPagar={() => setModal({ tipo: 'pagar', deuda: d })}
                onCorregir={() => setModal({ tipo: 'corregir', deuda: d })}
                onEditar={() => setModal({ tipo: 'editar', deuda: d })}
                onError={(err) => setToast({ variant: 'error', message: err?.message ?? 'Falló' })}
              />
            ))}
          </div>
        </>
      )}

      {modal && (
        <Modal isOpen onClose={cerrar} title={TITULOS[modal.tipo]}>
          {modal.tipo === 'pagar' ? (
            <PagarDeuda
              periodoId={periodoData.id}
              deudaId={modal.deuda.id}
              onListo={listo}
              onCancelar={cerrar}
            />
          ) : modal.tipo === 'corregir' ? (
            <CorregirSaldo deuda={modal.deuda} onListo={listo} />
          ) : (
            <FormularioDeuda deuda={modal.deuda} fondo={modal.fondo} onListo={listo} />
          )}
        </Modal>
      )}

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </div>
  )
}
