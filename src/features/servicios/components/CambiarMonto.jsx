import { useState } from 'react'
import { formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { historialMontos } from '@finanzasjg/core/servicios/calcular'
import {
  useCambiarMontoServicio,
  useCancelarCambioServicio,
} from '@finanzasjg/core/servicios/hooks'
import Button from '../../../components/ui/Button'
import { CamposMonto } from './FormularioServicio'

/** Cambia el monto desde un mes y muestra cómo fue cambiando. */
export default function CambiarMonto({ servicio, onListo }) {
  const cambiarMonto = useCambiarMontoServicio()
  const cancelar = useCancelarCambioServicio()
  const historial = historialMontos(servicio)
  const actual = periodoActual()
  const [datos, setDatos] = useState({
    monto: '',
    moneda: historial[0]?.moneda ?? 'ARS',
    desde: actual,
  })
  const [error, setError] = useState(null)
  const ocupado = cambiarMonto.isPending || cancelar.isPending
  const cambiar = (e) => setDatos((d) => ({ ...d, [e.target.name]: e.target.value }))

  const guardar = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      await cambiarMonto.mutateAsync({
        id: servicio.id,
        datos: { ...datos, monto: Number(datos.monto) },
      })
      onListo(`Nuevo monto desde ${formatMonthLabel(datos.desde)}`)
    } catch (err) {
      setError(err?.message ?? 'No se pudo cambiar el monto')
    }
  }

  const cancelarCambio = async (desde) => {
    setError(null)
    try {
      await cancelar.mutateAsync({ id: servicio.id, desde })
    } catch (err) {
      setError(err?.message ?? 'No se pudo cancelar el cambio')
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4" noValidate>
      <CamposMonto
        datos={datos}
        cambiar={cambiar}
        ayuda="Los meses anteriores no cambian. Un cobro que corregiste a mano tampoco."
        autoFocus
      />
      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={ocupado} className="w-full">
        {ocupado ? 'Guardando...' : 'Cambiar monto'}
      </Button>

      <div>
        <h3 className="text-sm font-semibold text-slate-900">Historial</h3>
        <ul className="mt-1 divide-y divide-slate-100 text-sm">
          {historial.map((m, i) => (
            <li key={m.desde} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-slate-600">
                Desde {formatMonthLabel(m.desde)}
                {m.desde > actual && ' (programado)'}
              </span>
              <span className="flex items-center gap-2">
                {m.variacion !== null && (
                  <span className="text-xs text-slate-500">
                    {m.variacion > 0 ? '+' : ''}
                    {Math.round(m.variacion)} %
                  </span>
                )}
                <span className="font-medium text-slate-900">
                  {formatEnMoneda(m.moneda, m.monto)}
                </span>
                {m.desde > actual && i < historial.length - 1 && (
                  <button
                    type="button"
                    onClick={() => cancelarCambio(m.desde)}
                    disabled={ocupado}
                    aria-label={`Cancelar el cambio de ${formatMonthLabel(m.desde)}`}
                    className="rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </form>
  )
}
