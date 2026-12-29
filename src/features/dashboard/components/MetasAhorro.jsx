import { useState } from 'react'
import { Target } from 'lucide-react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Modal from '../../../components/ui/Modal'
import { formatCurrency, formatMonthLabel, hoyLocal } from '@finanzasjg/core/formatters'
import { calcularMeta } from '@finanzasjg/core/metas/calcular'
import { useGuardarMeta, useMetas } from '@finanzasjg/core/metas/hooks'

function FormularioMeta({ meta, onListo }) {
  const guardar = useGuardarMeta()
  const [objetivo, setObjetivo] = useState(meta.objetivo ? String(meta.objetivo) : '')
  // input type="month" trabaja con "YYYY-MM".
  const [mes, setMes] = useState(meta.fecha ? meta.fecha.slice(0, 7) : '')
  const [inicial, setInicial] = useState(meta.inicial ? String(meta.inicial) : '')

  const enviar = (e) => {
    e.preventDefault()
    guardar.mutate(
      {
        plantillaId: meta.plantillaId,
        meta: {
          objetivo: Number(objetivo),
          fecha: mes ? `${mes}-01` : null,
          inicial: Number(inicial || 0),
        },
      },
      { onSuccess: onListo },
    )
  }
  const quitar = () =>
    guardar.mutate(
      { plantillaId: meta.plantillaId, meta: { objetivo: null, fecha: null, inicial: 0 } },
      { onSuccess: onListo },
    )

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Input
        id="meta-objetivo"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        label="Objetivo"
        value={objetivo}
        onChange={(e) => setObjetivo(e.target.value)}
        required
      />
      <Input
        id="meta-mes"
        type="month"
        label="Para cuándo (opcional)"
        value={mes}
        onChange={(e) => setMes(e.target.value)}
      />
      <Input
        id="meta-inicial"
        type="number"
        inputMode="decimal"
        step="0.01"
        label="Lo que ya tenías ahorrado antes de usar la app"
        value={inicial}
        onChange={(e) => setInicial(e.target.value)}
      />
      {guardar.error && <p className="text-sm text-red-700">{guardar.error.message}</p>}
      <div className="flex justify-end gap-3">
        {meta.objetivo && (
          <Button type="button" variant="secondary" onClick={quitar} disabled={guardar.isPending}>
            Quitar meta
          </Button>
        )}
        <Button type="submit" disabled={guardar.isPending}>
          Guardar
        </Button>
      </div>
    </form>
  )
}

function Meta({ meta, onEditar }) {
  if (!meta.objetivo) {
    return (
      <li className="flex items-center justify-between gap-3 py-3">
        <div>
          <p className="font-medium text-slate-900">{meta.nombre}</p>
          <p className="text-sm text-slate-500">Llevás {formatCurrency(meta.acumulado)}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={onEditar}>
          <Target className="h-4 w-4" />
          Ponerle meta
        </Button>
      </li>
    )
  }
  const e = calcularMeta({
    objetivo: meta.objetivo,
    acumulado: meta.acumulado,
    fecha: meta.fecha,
    aporteMensual: meta.aporteMensual,
    hoy: hoyLocal(),
  })
  let detalle
  if (e.alcanzada) detalle = '¡Meta cumplida!'
  else if (e.vencida) detalle = `Se pasó la fecha; faltan ${formatCurrency(e.faltan)}.`
  else if (e.aporteSugerido != null)
    detalle = `Para llegar en ${formatMonthLabel(meta.fecha)} aportá ${formatCurrency(e.aporteSugerido)} por mes${
      e.aporteSugerido > meta.aporteMensual && meta.aporteMensual > 0
        ? ` (hoy le asignás ${formatCurrency(meta.aporteMensual)})`
        : ''
    }.`
  else if (e.mesesAlRitmo != null)
    detalle = `Al ritmo actual llegás en ${e.mesesAlRitmo} ${e.mesesAlRitmo === 1 ? 'mes' : 'meses'}.`
  else detalle = 'Asignale plata todos los meses para avanzar.'

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium text-slate-900">{meta.nombre}</p>
          <p className="text-sm text-slate-600">
            {formatCurrency(e.acumulado)} de {formatCurrency(e.objetivo)}
          </p>
        </div>
        <button
          type="button"
          onClick={onEditar}
          className="text-sm font-medium text-slate-600 underline hover:text-slate-900"
        >
          Editar
        </button>
      </div>
      <div
        role="progressbar"
        aria-label={`Avance de ${meta.nombre}`}
        aria-valuenow={Math.round(e.porcentaje)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full ${e.alcanzada ? 'bg-emerald-500' : e.vencida ? 'bg-amber-500' : 'bg-slate-900'}`}
          style={{ width: `${e.porcentaje}%` }}
        />
      </div>
      <p className="text-sm text-slate-600">
        {Math.round(e.porcentaje)} % · {detalle}
      </p>
    </li>
  )
}

/** F3: metas de los fondos de ahorro e inversion. */
export default function MetasAhorro() {
  const { data: metas, isLoading, error } = useMetas()
  const [editando, setEditando] = useState(null)
  if (error) return <p className="text-sm text-red-700">{error.message}</p>
  if (isLoading || !metas?.length) return null

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-semibold text-slate-900">Metas de tus fondos</h3>
      <ul className="divide-y divide-slate-100">
        {metas.map((m) => (
          <Meta key={m.plantillaId} meta={m} onEditar={() => setEditando(m)} />
        ))}
      </ul>
      <Modal
        isOpen={Boolean(editando)}
        onClose={() => setEditando(null)}
        title={`Meta: ${editando?.nombre ?? ''}`}
      >
        {editando && <FormularioMeta meta={editando} onListo={() => setEditando(null)} />}
      </Modal>
    </section>
  )
}
