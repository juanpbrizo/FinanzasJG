import { useState } from 'react'
import { Check, Pencil, Plus, X } from 'lucide-react'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { deudaDelFondo } from '@finanzasjg/core/deudas/calcular'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { estadoFondo } from '@finanzasjg/core/presupuesto/estadoFondo'

const COLOR_BARRA = {
  ok: 'bg-emerald-500',
  alerta: 'bg-amber-500',
  excedido: 'bg-red-500',
}

function FondoCard({
  fondo,
  deuda,
  onUpdatePresupuesto,
  onVerGastos,
  onAgregarPlata,
  onPagarDeuda,
  isLocked: mesCerrado,
  isSaving,
}) {
  // Un fondo que ya es un frasco queda solo para ver los gastos que tuvo.
  // La línea de servicios sigue sola a lo que se cobra.
  const isLocked = mesCerrado || fondo.convertido || fondo.de_servicios
  const [isEditing, setIsEditing] = useState(false)
  const [valor, setValor] = useState('')

  const { gastado: gastoTotal, presupuesto, disponible, porcentaje, nivel } = estadoFondo(fondo)

  // Un fondo de deuda pasado necesita plata; si no, lo que toca es pagarla.
  const pagaDeuda = Boolean(deuda) && disponible >= 0

  const abrirEdicion = () => {
    setValor(String(presupuesto))
    setIsEditing(true)
  }

  const guardar = () => {
    const monto = Number(valor)
    if (!Number.isFinite(monto) || monto < 0) return
    onUpdatePresupuesto?.(fondo.id, monto)
    setIsEditing(false)
  }

  return (
    <div className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h4 className="font-semibold text-slate-900">{fondo.nombre}</h4>
          {fondo.convertido && (
            <p className="text-xs text-slate-500">{fondo.tipo === 'inversion'
                ? 'Ahora lo ves en Inversiones.'
                : 'Ahora es un frasco: lo ves en Ahorro.'}</p>
          )}
          {deuda && (
            <p className="text-xs text-slate-500">
              {deuda.saldo > 0
                ? `Debés ${formatEnMoneda(deuda.moneda, deuda.saldo)}`
                : 'Deuda saldada'}
            </p>
          )}
          {fondo.de_servicios && (
            <p className="text-xs text-slate-500">
              Se descuenta solo cada mes. Lo cambiás en Servicios.
            </p>
          )}
          <p className="mt-2 text-sm">
            <span className="text-slate-900 font-medium">{formatCurrency(presupuesto)}</span>
            <span className="text-slate-600"> - </span>
            <span className="text-red-600 font-medium">{formatCurrency(gastoTotal)}</span>
            <span className="text-slate-600"> = </span>
            <span
              className={`font-semibold ${disponible > 0 ? 'text-emerald-600' : 'text-red-700'}`}
            >
              {formatCurrency(disponible)}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onVerGastos?.(fondo)}
            title={`Ver gastos de ${fondo.nombre}`}
            className="cursor-pointer rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {fondo.tipo}
          </button>
          {!isLocked && pagaDeuda && deuda.saldo > 0 && (
            <button
              type="button"
              onClick={() => onPagarDeuda?.(deuda)}
              aria-label={`Pagar ${deuda.nombre}`}
              className="rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-700"
            >
              Pagar deuda
            </button>
          )}
          {!isLocked && !pagaDeuda && (
            <button
              type="button"
              onClick={() => onAgregarPlata?.(fondo)}
              aria-label={`Agregar plata a ${fondo.nombre}`}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar plata
            </button>
          )}
          {!isLocked && !isEditing && (
            <button
              type="button"
              onClick={abrirEdicion}
              title="Ajustar presupuesto del mes"
              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {isEditing && (
        <div className="mt-3 flex items-center gap-2">
          <label htmlFor={`presupuesto-${fondo.id}`} className="sr-only">
            Presupuesto de {fondo.nombre}
          </label>
          <input
            id={`presupuesto-${fondo.id}`}
            type="number"
            min="0"
            step="0.01"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="w-40 rounded-md border border-slate-300 px-2 py-1 text-sm focus:border-slate-900 focus:outline-none"
          />
          <button
            type="button"
            onClick={guardar}
            disabled={isSaving}
            title="Guardar presupuesto"
            className="rounded bg-slate-900 p-1.5 text-white hover:bg-slate-700 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            title="Cancelar"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Barra de progreso */}
      <div className="mt-3 flex items-center gap-2">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-label={`Consumo de ${fondo.nombre}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Number.isFinite(porcentaje) ? Math.round(Math.min(porcentaje, 100)) : 100}
        >
          <div
            className={`h-full transition-colors ${COLOR_BARRA[nivel]}`}
            style={{ width: `${Number.isFinite(porcentaje) ? Math.min(porcentaje, 100) : 100}%` }}
          />
        </div>
        {presupuesto > 0 && (
          <span
            className={`w-12 text-right text-xs font-medium ${
              nivel === 'excedido'
                ? 'text-red-700'
                : nivel === 'alerta'
                  ? 'text-amber-700'
                  : 'text-slate-500'
            }`}
          >
            {Math.round(porcentaje)} %
          </span>
        )}
      </div>

      {/* Lista de categorias */}
      {fondo.categorias_mensuales && fondo.categorias_mensuales.length > 0 && (
        <ul className="mt-3 space-y-1">
          {fondo.categorias_mensuales.map((cat) => {
            const catGasto = (cat.movimientos ?? []).reduce((s, mov) => s + (mov.monto ?? 0), 0)
            return (
              <li key={cat.id} className="text-xs text-slate-600">
                <span className="font-medium">{cat.nombre}</span>: {formatCurrency(catGasto)} /{' '}
                {formatCurrency(cat.monto_presupuestado)}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default function FondosList({
  fondos,
  deudas,
  onUpdatePresupuesto,
  onVerGastos,
  onAgregarPlata,
  onPagarDeuda,
  isLocked,
  isSaving,
}) {
  if (!fondos || fondos.length === 0) {
    return (
      <div className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-600">
        No hay fondos en este mes. Creá tu plantilla en Configuración y luego usá el botón
        &laquo;Sincronizar Fondos&raquo;.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {fondos.map((fondo) => (
        <FondoCard
          key={fondo.id}
          fondo={fondo}
          deuda={deudaDelFondo(fondo, deudas)}
          onUpdatePresupuesto={onUpdatePresupuesto}
          onVerGastos={onVerGastos}
          onAgregarPlata={onAgregarPlata}
          onPagarDeuda={onPagarDeuda}
          isLocked={isLocked}
          isSaving={isSaving}
        />
      ))}
    </div>
  )
}
