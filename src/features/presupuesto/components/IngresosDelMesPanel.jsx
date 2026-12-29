import { Trash2, Edit2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { detalleMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import Button from '../../../components/ui/Button'
import { useConfirm } from '../../../components/ui/confirmContext'

export default function IngresosDelMesPanel({ ingresos, isLoading, onEdit, onDelete, isDisabled }) {
  const confirm = useConfirm()
  if (isLoading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm text-slate-500">Cargando ingresos...</p>
      </div>
    )
  }

  if (!ingresos || ingresos.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm text-slate-500">Sin ingresos registrados en este período.</p>
      </div>
    )
  }

  // Calcular total de ingresos
  const totalIngresos = ingresos.reduce((sum, ing) => sum + (ing.monto || 0), 0)
  const totalFijos = ingresos
    .filter((ing) => ing.es_fijo)
    .reduce((sum, ing) => sum + (ing.monto || 0), 0)

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-medium text-slate-900">Ingresos del Período ({ingresos.length})</h4>
          <p className="text-xs text-slate-500">
            Fijos {formatCurrency(totalFijos)} · Extras {formatCurrency(totalIngresos - totalFijos)}{' '}
            ·{' '}
            <Link to="/ingresos" className="underline hover:text-slate-900">
              Ver evolución
            </Link>
          </p>
        </div>
        <span className="text-sm font-semibold text-slate-700">
          Total: {formatCurrency(totalIngresos)}
        </span>
      </div>

      <div className="space-y-2">
        {ingresos.map((ingreso) => (
          <div
            key={ingreso.id}
            className="flex items-center justify-between gap-3 rounded border border-slate-100 bg-slate-50 p-3"
          >
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <p className="font-medium text-slate-900">{ingreso.descripcion}</p>
                {ingreso.es_fijo && (
                  <span className="inline-block bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-700 rounded">
                    Fijo
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {[formatDate(ingreso.fecha), detalleMoneda(ingreso)].filter(Boolean).join(' · ')}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-900">{formatCurrency(ingreso.monto)}</span>
              <div className="flex gap-1">
                <button
                  onClick={() => onEdit(ingreso)}
                  disabled={isDisabled}
                  className="rounded p-1.5 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="Editar ingreso"
                >
                  <Edit2 className="w-4 h-4 text-slate-600" />
                </button>
                <button
                  onClick={async () => {
                    const ok = await confirm({
                      titulo: 'Eliminar ingreso',
                      mensaje: `¿Eliminar el ingreso "${ingreso.descripcion}"?`,
                      textoConfirmar: 'Eliminar',
                      peligro: true,
                    })
                    if (ok) onDelete(ingreso.id)
                  }}
                  disabled={isDisabled}
                  className="rounded p-1.5 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  title="Eliminar ingreso"
                >
                  <Trash2 className="w-4 h-4 text-red-600" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
