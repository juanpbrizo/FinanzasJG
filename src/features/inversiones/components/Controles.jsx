import { formatMonthLabel } from '@finanzasjg/core/formatters'
import { PLAZOS } from '@finanzasjg/core/inversiones/calcular'
import Input from '../../../components/ui/Input'

/** Años que muestra el gráfico. */
export function Plazos({ anios, onCambiar }) {
  return (
    <div role="radiogroup" aria-label="Plazo" className="flex flex-wrap gap-1">
      {PLAZOS.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={anios === n}
          onClick={() => onCambiar(n)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ring-1 ring-inset ring-slate-300 ${
            anios === n ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {n} años
        </button>
      ))}
    </div>
  )
}

/** Descontar la inflación: propone la del último año y se puede cambiar. */
export function ControlInflacion({ inflacion }) {
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={inflacion.activa}
          onChange={(e) => inflacion.setActiva(e.target.checked)}
        />
        Descontar la inflación
      </label>
      {inflacion.activa && (
        <div className="max-w-sm space-y-1">
          <Input
            id="inflacion-anual"
            inputMode="decimal"
            label="Inflación por año (%)"
            value={inflacion.texto}
            onChange={(e) => inflacion.setTexto(e.target.value)}
          />
          <p className="text-xs text-slate-500" role="status">
            {inflacion.cargando && 'Buscando la inflación publicada...'}
            {inflacion.sinDatos && 'No se pudo bajar la inflación: escribila vos.'}
            {inflacion.ultimoMes &&
              `Se propone la de los últimos 12 meses de ${inflacion.fuente}, hasta ${formatMonthLabel(`${inflacion.ultimoMes}-01`)}. Los montos quedan en plata de hoy.`}
          </p>
          {inflacion.error && <p className="text-xs text-red-700">{inflacion.error}</p>}
        </div>
      )}
    </div>
  )
}

/** Un número con su etiqueta. */
export function Dato({ titulo, valor, detalle, color = 'text-slate-900' }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{titulo}</p>
      <p className={`text-xl font-bold ${color}`}>{valor}</p>
      {detalle && <p className="text-xs text-slate-500">{detalle}</p>}
    </div>
  )
}

export function MensajeError({ children }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
      {children}
    </p>
  )
}
