import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  hoyLocal,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { estadoFrasco, totalEnFrascos } from '@finanzasjg/core/frascos/calcular'
import {
  useBorrarMovimientoFrasco,
  useFondosPorConvertir,
  useFrascos,
  useMovimientosFrasco,
} from '@finanzasjg/core/frascos/hooks'
import { formatEnMoneda, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import Button from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import Modal from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import Toast from '../../components/ui/Toast'
import AportesPendientes from './components/AportesPendientes'
import ConvertirFondos from './components/ConvertirFondos'
import FormularioFrasco from './components/FormularioFrasco'
import MoverPlataFrasco from './components/MoverPlataFrasco'

function Movimientos({ frasco, onError }) {
  const confirm = useConfirm()
  const { data, isLoading, error } = useMovimientosFrasco(frasco.id)
  const borrar = useBorrarMovimientoFrasco()
  if (isLoading) return <p className="text-sm text-slate-500">Cargando...</p>
  if (error) return <p className="text-sm text-red-700">{error.message}</p>
  if (!data.length) return <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>

  const deshacer = async (m) => {
    const ok = await confirm({
      titulo: 'Borrar movimiento',
      mensaje:
        m.monto > 0
          ? `${formatEnMoneda(frasco.moneda, m.monto)} vuelven a estar disponibles.`
          : `${formatEnMoneda(frasco.moneda, -m.monto)} vuelven al frasco.`,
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
            {m.nota && <span className="block text-xs text-slate-500">{m.nota}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className={m.monto > 0 ? 'text-emerald-700' : 'text-slate-900'}>
              {m.monto > 0 ? '+' : '−'}
              {formatEnMoneda(frasco.moneda, Math.abs(m.monto))}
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

function TarjetaFrasco({ frasco, puedeMover, onMover, onEditar, onError }) {
  const [abierta, setAbierta] = useState(false)
  const { porcentaje, lleno, detalle } = estadoFrasco(frasco, hoyLocal())
  return (
    <article className="space-y-3 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{frasco.nombre}</h2>
        <button
          type="button"
          onClick={onEditar}
          aria-label={`Editar ${frasco.nombre}`}
          className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
        >
          Editar
        </button>
      </div>
      <p className="text-sm text-slate-600">
        <span className="text-xl font-bold text-slate-900">
          {formatEnMoneda(frasco.moneda, frasco.saldo)}
        </span>
        {frasco.tope !== null && ` de ${formatEnMoneda(frasco.moneda, frasco.tope)}`}
      </p>
      {porcentaje !== null && (
        <div
          role="progressbar"
          aria-label={`Avance de ${frasco.nombre}`}
          aria-valuenow={Math.round(porcentaje)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className={`h-full rounded-full ${lleno ? 'bg-emerald-500' : 'bg-slate-900'}`}
            style={{ width: `${porcentaje}%` }}
          />
        </div>
      )}
      <p className="text-sm text-slate-600">
        {porcentaje !== null && !lleno && `${Math.round(porcentaje)} % · `}
        {detalle}
      </p>
      {frasco.aporteAutomatico !== null && frasco.tope !== null && (
        <p className="text-xs text-slate-500">
          Se guardan {formatEnMoneda(frasco.moneda, frasco.aporteAutomatico)} al armar cada mes.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onMover('guardar')} disabled={!puedeMover}>
          Guardar
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onMover('sacar')}
          disabled={!puedeMover || frasco.saldo <= 0}
        >
          Sacar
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
      {abierta && <Movimientos frasco={frasco} onError={onError} />}
    </article>
  )
}

/** Ahorro: frascos con tope, separados de los fondos de cada mes. */
export default function AhorroPage() {
  const periodo = periodoActual()
  const { data: frascos, isLoading, error } = useFrascos()
  const { data: porConvertir } = useFondosPorConvertir()
  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)

  if (isLoading) return <Spinner />
  if (error) {
    return (
      <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
        No se pudieron cargar los frascos: {error.message}
      </div>
    )
  }

  const cerrar = () => setModal(null)
  const listo = (message) => {
    setModal(null)
    setToast({ variant: 'success', message })
  }
  const fallo = (err) => setToast({ variant: 'error', message: err?.message ?? 'Falló' })
  const puedeMover = Boolean(periodoData) && periodoData.estado !== 'cerrado'
  const total = totalEnFrascos(frascos)
  const hayDolares = frascos.some((f) => f.moneda === 'USD')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Ahorro</h1>
        <Button onClick={() => setModal({ tipo: 'frasco' })}>
          <Plus className="h-4 w-4" />
          Nuevo frasco
        </Button>
      </div>

      {porConvertir?.length > 0 && (
        <ConvertirFondos
          key={porConvertir.map((f) => `${f.plantilla_id}:${f.saldo}`).join()}
          fondos={porConvertir}
          onListo={listo}
        />
      )}

      {frascos.length > 0 && !cargandoPeriodo && !puedeMover && (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          {periodoData
            ? `${formatMonthLabel(periodo)} está cerrado: reabrilo para guardar o sacar plata.`
            : `Todavía no armaste ${formatMonthLabel(periodo)}: hacelo para guardar o sacar plata.`}{' '}
          <Link to={`/mes/${periodo}`} className="font-medium underline">
            Ir al mes
          </Link>
        </p>
      )}

      {puedeMover && (
        <AportesPendientes
          periodoId={periodoData.id}
          onGuardar={(frasco, monto) =>
            setModal({ tipo: 'mover', sentido: 'guardar', frasco, monto })
          }
        />
      )}

      {frascos.length === 0 ? (
        <div className="rounded-lg bg-slate-50 p-6 text-sm text-slate-600">
          Creá un frasco para cada cosa que quieras juntar, por ejemplo una mudanza o un teléfono, y
          ponele un tope. Lo que guardás deja de contar como disponible, y si lo necesitás lo sacás
          y vuelve al mes.
        </div>
      ) : (
        <>
          <div className="space-y-2 rounded-lg bg-slate-900 p-4 text-white">
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-300">Ahorrado en pesos</p>
                <p className="text-2xl font-bold">{formatCurrency(total.ARS)}</p>
              </div>
              {hayDolares && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-300">
                    Ahorrado en dólares
                  </p>
                  <p className="text-2xl font-bold">{formatUsd(total.USD)}</p>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-300">
              Esta plata está en alguna de tus cuentas: no la sumes a esos saldos.
            </p>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {frascos.map((f) => (
              <TarjetaFrasco
                key={f.id}
                frasco={f}
                puedeMover={puedeMover}
                onMover={(sentido) => setModal({ tipo: 'mover', sentido, frasco: f })}
                onEditar={() => setModal({ tipo: 'frasco', frasco: f })}
                onError={fallo}
              />
            ))}
          </div>
        </>
      )}

      {modal?.tipo === 'frasco' && (
        <Modal isOpen onClose={cerrar} title={modal.frasco ? 'Editar frasco' : 'Nuevo frasco'}>
          <FormularioFrasco frasco={modal.frasco} onListo={listo} />
        </Modal>
      )}
      {modal?.tipo === 'mover' && (
        <Modal
          isOpen
          onClose={cerrar}
          title={modal.sentido === 'guardar' ? 'Guardar en un frasco' : 'Sacar de un frasco'}
        >
          <MoverPlataFrasco
            periodoId={periodoData.id}
            sentido={modal.sentido}
            frascoId={modal.frasco.id}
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
