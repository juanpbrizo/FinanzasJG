import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { NOMBRE_COTIZACION, TIPOS_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import {
  useActualizarCotizaciones,
  useCotizaciones,
  useGuardarCotizaciones,
} from '@finanzasjg/core/moneda/hooks'

const fechaHora = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' })

function Formulario({ cotizaciones, onGuardado }) {
  const [valores, setValores] = useState(() =>
    Object.fromEntries(TIPOS_COTIZACION.map((t) => [t, String(cotizaciones[t]?.valor ?? '')])),
  )
  const guardar = useGuardarCotizaciones()
  const actualizar = useActualizarCotizaciones()

  const enviar = (e) => {
    e.preventDefault()
    guardar.mutate(
      Object.fromEntries(
        Object.entries(valores)
          .filter(([, v]) => Number(v) > 0)
          .map(([t, v]) => [t, Number(v)]),
      ),
      { onSuccess: onGuardado },
    )
  }

  const error = guardar.error || actualizar.error

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {TIPOS_COTIZACION.map((tipo) => (
          <div key={tipo}>
            <Input
              id={`cotizacion-${tipo}`}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              label={`Dólar ${NOMBRE_COTIZACION[tipo]}`}
              value={valores[tipo]}
              onChange={(e) => setValores((v) => ({ ...v, [tipo]: e.target.value }))}
            />
            {cotizaciones[tipo] && (
              <p className="mt-1 text-xs text-slate-500">
                Actualizado {fechaHora.format(new Date(cotizaciones[tipo].actualizado))}
              </p>
            )}
          </div>
        ))}
      </div>
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={guardar.isPending}>
          {guardar.isPending ? 'Guardando...' : 'Guardar'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={actualizar.isPending}
          onClick={() => actualizar.mutate(undefined, { onSuccess: onGuardado })}
        >
          <RefreshCw className="h-4 w-4" />
          {actualizar.isPending ? 'Consultando...' : 'Traer de internet'}
        </Button>
      </div>
    </form>
  )
}

/**
 * F1: cotizaciones del dolar que usan los gastos y suscripciones en dolares.
 * Se actualizan solas desde dolarapi.com cada 6 horas; aca se pueden corregir.
 */
export default function CotizacionesDolar({ onGuardado }) {
  const { data, isLoading, error, dataUpdatedAt } = useCotizaciones()
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Cotización del dólar</h2>
        <p className="mt-1 text-sm text-slate-600">
          Se usa para pasar a pesos los gastos, servicios y suscripciones en dólares. Se actualiza
          sola desde dolarapi.com (precio de venta); las suscripciones usan el dólar tarjeta, o el
          oficial si no hay, y los servicios el oficial.
        </p>
      </div>
      {isLoading && <p className="text-sm text-slate-500">Cargando...</p>}
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      {data && <Formulario key={dataUpdatedAt} cotizaciones={data} onGuardado={onGuardado} />}
    </div>
  )
}
