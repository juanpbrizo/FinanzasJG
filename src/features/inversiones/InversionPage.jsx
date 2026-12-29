import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { formatDate, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import {
  CAPITALIZACIONES,
  curvasDeInversion,
  formatProyectado,
  formatTasa,
  fraseRendimiento,
  puestoYGanado,
  rendimientoReal,
} from '@finanzasjg/core/inversiones/calcular'
import {
  useBorrarAjusteInversion,
  useBorrarMovimientoInversion,
  useDescontarInflacion,
  useHistoriaInversion,
  useInversiones,
} from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import Button from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import Modal from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import Toast from '../../components/ui/Toast'
import AjustarInversion from './components/AjustarInversion'
import { ControlInflacion, Dato, Plazos } from './components/Controles'
import FormularioInversion from './components/FormularioInversion'
import GraficoProyeccion from './components/GraficoProyeccion'
import MoverPlataInversion from './components/MoverPlataInversion'

const conSigno = (moneda, monto) =>
  `${monto < 0 ? '−' : '+'}${formatEnMoneda(moneda, Math.abs(monto))}`
const colorDe = (monto) => (monto < 0 ? 'text-red-700' : 'text-emerald-700')

/** Lo que rindió de verdad según los ajustes. */
function Rendimiento({ inversion, historia, inflacion }) {
  const real = rendimientoReal(inversion, historia.ajustes, historia.flujos)
  const sinInflacion =
    inflacion.publicada &&
    rendimientoReal(inversion, historia.ajustes, historia.flujos, inflacion.publicada)
  if (!real) {
    return (
      <p className="text-sm text-slate-600">
        Tocá «Ajustar capital» y decí cuánto tenés hoy: la app calcula cuánto rindió y qué TNA real
        tuviste, contando desde cuándo estuvo cada aporte.
      </p>
    )
  }
  const { ultimo } = real
  return (
    <div className="space-y-3">
      <p className="font-medium text-slate-900">{fraseRendimiento(ultimo)}</p>
      <p className="text-sm text-slate-600">
        Del {formatDate(ultimo.desde)} al {formatDate(ultimo.hasta)}: pusiste{' '}
        {formatEnMoneda(inversion.moneda, ultimo.puesto)}, tenías{' '}
        {formatEnMoneda(inversion.moneda, ultimo.final)} y la diferencia es{' '}
        <span className={colorDe(ultimo.ganancia)}>
          {conSigno(inversion.moneda, ultimo.ganancia)}
        </span>
        .
      </p>
      {sinInflacion && (
        <p className="text-sm text-slate-600">
          Descontando la inflación, la diferencia es{' '}
          <span className={colorDe(sinInflacion.ultimo.ganancia)}>
            {conSigno(inversion.moneda, sinInflacion.ultimo.ganancia)}
          </span>
          {sinInflacion.ultimo.anual !== null &&
            ` y el rendimiento por año, ${formatTasa(sinInflacion.ultimo.anual)}`}
          .
        </p>
      )}
      {real.tramos.length > 1 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-600">Ver cada ajuste</summary>
          <ul className="mt-2 divide-y divide-slate-100">
            {[...real.tramos].reverse().map((t, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5 text-slate-700">
                <span>
                  {formatDate(t.desde)} al {formatDate(t.hasta)}
                </span>
                <span>
                  <span className={colorDe(t.ganancia)}>
                    {conSigno(inversion.moneda, t.ganancia)}
                  </span>
                  {t.tna !== null && ` · TNA ${formatTasa(t.tna)}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function Historia({ inversion, historia, onError }) {
  const confirm = useConfirm()
  const borrarMovimiento = useBorrarMovimientoInversion()
  const borrarAjuste = useBorrarAjusteInversion()
  const filas = [...historia.flujos, ...historia.ajustes].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || Date.parse(b.creado) - Date.parse(a.creado),
  )
  if (!filas.length) return <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>

  const borrar = async (fila) => {
    const esAjuste = fila.tipo === 'ajuste'
    const ok = await confirm({
      titulo: esAjuste ? 'Borrar ajuste' : 'Borrar movimiento',
      mensaje: esAjuste
        ? 'El capital vuelve a ser el de antes de este ajuste.'
        : fila.monto > 0
          ? `${formatEnMoneda(inversion.moneda, fila.monto)} vuelven a estar disponibles.`
          : `${formatEnMoneda(inversion.moneda, -fila.monto)} vuelven a la inversión.`,
      textoConfirmar: 'Borrar',
      peligro: true,
    })
    if (ok) (esAjuste ? borrarAjuste : borrarMovimiento).mutate(fila.id, { onError })
  }

  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {filas.map((f) => (
        <li key={f.id} className="flex items-start justify-between gap-3 py-2">
          <span className="min-w-0 text-slate-800">
            {f.tipo === 'ajuste' ? 'Ajustaste el capital' : f.titulo}
            <span className="ml-2 text-xs text-slate-500">{formatDate(f.fecha)}</span>
            {f.nota && <span className="block text-xs text-slate-500">{f.nota}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            {f.tipo === 'ajuste' ? (
              <span className="text-slate-900">
                = {formatEnMoneda(inversion.moneda, f.capital)}
              </span>
            ) : (
              <span className="text-slate-900">{conSigno(inversion.moneda, f.monto)}</span>
            )}
            {(f.tipo === 'ajuste' || f.sePuedeBorrar) && (
              <button
                type="button"
                onClick={() => borrar(f)}
                disabled={borrarMovimiento.isPending || borrarAjuste.isPending}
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

function Seccion({ titulo, children }) {
  return (
    <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
      {children}
    </section>
  )
}

function Detalle({ inversion }) {
  const navigate = useNavigate()
  const periodo = periodoActual()
  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const { data: historia, error } = useHistoriaInversion(inversion.id)
  const inflacion = useDescontarInflacion(inversion.moneda)
  const [anios, setAnios] = useState(10)
  const [conAporte, setConAporte] = useState(true)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)

  const { moneda } = inversion
  const puedeMover = Boolean(periodoData) && periodoData.estado !== 'cerrado'
  const cerrar = () => setModal(null)
  const listo = (message) => {
    cerrar()
    setToast({ variant: 'success', message })
  }
  const real = historia && rendimientoReal(inversion, historia.ajustes, historia.flujos)
  const curvas = curvasDeInversion(inversion, real?.ultimo.tna, {
    anios,
    conAporte,
    inflacion: inflacion.anual,
  })
  const { puesto, ganado } = puestoYGanado(inversion, historia?.flujos ?? [])
  const cadaCuanto = CAPITALIZACIONES.find(([n]) => n === inversion.capitalizacion)[1]

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link to="/inversiones" className="inline-flex items-center gap-1 text-sm text-slate-600">
          <ArrowLeft className="h-4 w-4" />
          Inversiones
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-900">{inversion.nombre}</h1>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => setModal({ tipo: 'mover', sentido: 'invertir' })}
              disabled={!puedeMover}
            >
              Invertir
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setModal({ tipo: 'ajustar' })}>
              Ajustar capital
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setModal({ tipo: 'mover', sentido: 'retirar' })}
              disabled={!puedeMover || inversion.capital <= 0}
            >
              Retirar
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setModal({ tipo: 'editar' })}>
              Editar
            </Button>
          </div>
        </div>
      </div>

      {!cargandoPeriodo && !puedeMover && (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          {periodoData
            ? `${formatMonthLabel(periodo)} está cerrado: reabrilo para invertir o retirar.`
            : `Todavía no armaste ${formatMonthLabel(periodo)}: hacelo para invertir o retirar.`}{' '}
          <Link to={`/mes/${periodo}`} className="font-medium underline">
            Ir al mes
          </Link>
        </p>
      )}
      {error && <p className="text-sm text-red-700">{error.message}</p>}

      <div className="grid gap-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:grid-cols-3 sm:p-6">
        <Dato
          titulo="Capital"
          valor={formatEnMoneda(moneda, inversion.capital)}
          detalle={
            inversion.fechaAjuste
              ? `Según tu ajuste del ${formatDate(inversion.fechaAjuste)}`
              : 'Sin contar intereses hasta que lo ajustes'
          }
        />
        {historia && (
          <>
            <Dato titulo="Lo que pusiste" valor={formatEnMoneda(moneda, puesto)} />
            {real && (
              <Dato
                titulo={ganado < 0 ? 'Perdiste' : 'Ganaste'}
                valor={formatEnMoneda(moneda, Math.abs(ganado))}
                color={colorDe(ganado)}
              />
            )}
          </>
        )}
        <p className="text-sm text-slate-600 sm:col-span-3">
          TNA estimada {formatTasa(inversion.tna)}. El interés se suma {cadaCuanto.toLowerCase()}.
          {inversion.aporteAutomatico !== null &&
            ` Se invierten ${formatEnMoneda(moneda, inversion.aporteAutomatico)} al armar cada mes.`}
        </p>
      </div>

      <Seccion titulo="Cuánto puede crecer">
        <Plazos anios={anios} onCambiar={setAnios} />
        <GraficoProyeccion curvas={curvas} moneda={moneda} />
        <div className="space-y-1 text-sm text-slate-700">
          {curvas.map((c) => {
            const fin = c.puntos[anios]
            return (
              <p key={c.clave}>
                {c.nombre}, en {anios} años:{' '}
                <strong className="text-slate-900">{formatProyectado(moneda, fin.total)}</strong>.{' '}
                {formatProyectado(moneda, fin.puesto)} los ponés vos y{' '}
                {formatProyectado(moneda, fin.total - fin.puesto)} es lo que rinde.
              </p>
            )
          })}
        </div>
        {inversion.aporteAutomatico !== null && (
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={conAporte}
              onChange={(e) => setConAporte(e.target.checked)}
            />
            Contar el aporte de cada mes
          </label>
        )}
        <ControlInflacion inflacion={inflacion} />
        <p className="text-xs text-slate-500">
          Es una cuenta con una tasa fija, no una promesa: el rendimiento real va a variar.
          {inflacion.activa &&
            inversion.aporteAutomatico !== null &&
            ' Los aportes se cuentan siempre por el mismo monto, sin aumentarlos con la inflación.'}
        </p>
      </Seccion>

      {historia && (
        <Seccion titulo="Cuánto rindió de verdad">
          <Rendimiento inversion={inversion} historia={historia} inflacion={inflacion} />
        </Seccion>
      )}
      {historia && (
        <Seccion titulo="Movimientos">
          <Historia
            inversion={inversion}
            historia={historia}
            onError={(err) => setToast({ variant: 'error', message: err?.message ?? 'Falló' })}
          />
        </Seccion>
      )}

      {modal?.tipo === 'mover' && (
        <Modal
          isOpen
          onClose={cerrar}
          title={modal.sentido === 'invertir' ? 'Invertir' : 'Retirar plata'}
        >
          <MoverPlataInversion
            periodoId={periodoData.id}
            sentido={modal.sentido}
            inversionId={inversion.id}
            onListo={listo}
            onCancelar={cerrar}
          />
        </Modal>
      )}
      {modal?.tipo === 'ajustar' && (
        <Modal isOpen onClose={cerrar} title="Ajustar capital">
          <AjustarInversion inversion={inversion} onListo={listo} onCancelar={cerrar} />
        </Modal>
      )}
      {modal?.tipo === 'editar' && (
        <Modal isOpen onClose={cerrar} title="Editar inversión">
          <FormularioInversion
            inversion={inversion}
            onListo={listo}
            onEliminada={() => navigate('/inversiones', { replace: true })}
          />
        </Modal>
      )}
      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </div>
  )
}

/** Una inversión: su proyección, lo que rindió y sus movimientos. */
export default function InversionPage() {
  const { id } = useParams()
  const { data: inversiones, isLoading, error } = useInversiones()
  if (isLoading) return <Spinner />
  const inversion = inversiones?.find((i) => i.id === id)
  if (!inversion) {
    return (
      <div className="space-y-2 rounded-lg bg-slate-50 p-6 text-sm text-slate-600">
        <p>{error?.message ?? 'No se encontró la inversión.'}</p>
        <Link to="/inversiones" className="font-medium underline">
          Ver tus inversiones
        </Link>
      </div>
    )
  }
  return <Detalle key={id} inversion={inversion} />
}
