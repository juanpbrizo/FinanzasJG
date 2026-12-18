import { AlertTriangle } from 'lucide-react'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { fondosEnAlerta } from '@finanzasjg/core/presupuesto/estadoFondo'

/**
 * Aviso arriba del mes con los fondos que llegaron al 80 % o se pasaron.
 */
export default function AvisoPresupuesto({ fondos }) {
  const alertas = fondosEnAlerta(fondos)
  if (alertas.length === 0) return null

  const excedidos = alertas.filter((a) => a.nivel === 'excedido').length

  return (
    <div
      role="status"
      className={`rounded-lg border p-4 text-sm ${
        excedidos > 0
          ? 'border-red-200 bg-red-50 text-red-900'
          : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      <div className="flex gap-2">
        <AlertTriangle className="h-5 w-5 flex-shrink-0" />
        <div className="flex-1">
          <p className="font-semibold">
            {excedidos > 0
              ? `${excedidos} ${excedidos === 1 ? 'fondo se pasó' : 'fondos se pasaron'} del presupuesto`
              : `${alertas.length} ${alertas.length === 1 ? 'fondo está' : 'fondos están'} cerca del límite`}
          </p>
          <ul className="mt-2 space-y-1">
            {alertas.map(({ fondo, porcentaje, disponible, nivel }) => (
              <li key={fondo.id}>
                <span className="font-medium">{fondo.nombre}</span>:{' '}
                {Number.isFinite(porcentaje) ? `${Math.round(porcentaje)} %` : 'sin presupuesto'}
                {' · '}
                {nivel === 'excedido'
                  ? `pasado por ${formatCurrency(-disponible)}`
                  : `quedan ${formatCurrency(disponible)}`}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
