import { useMemo, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { factoresPesosDeHoy } from '@finanzasjg/core/inflacion/ipc'
import { useInflacion } from '@finanzasjg/core/inflacion/hooks'

const SERIES = [
  { clave: 'gastado', campo: 'total_gastado', nombre: 'Gastado', color: '#6366f1' },
  { clave: 'ahorro_inversion', campo: 'monto_ahorro_inversion', nombre: 'Ahorro/Inversión', color: '#10b981' },
  { clave: 'deuda_tc', campo: 'deuda_tc_comprometida', nombre: 'Deuda TC Comprometida', color: '#ef4444' },
]

const nombreMes = (mes) => formatMonthLabel(`${mes}-01`)

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** '2026-11-01' -> 'nov 26', para que el eje no se corte. */
const mesCorto = (periodo) => `${MESES_CORTOS[Number(periodo.slice(5, 7)) - 1]} ${periodo.slice(2, 4)}`
const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })

/**
 * Gráfico de línea: evolución de gasto, ahorro y deuda TC en 12 meses.
 * A3: se puede ver en pesos de hoy (ajustado por IPC del INDEC).
 */
export default function EvolucionFinancieraLine({ analyticsAnual, isLoading }) {
  const [ajustar, setAjustar] = useState(false)
  const inflacion = useInflacion({ enabled: ajustar })
  const base = periodoActual()

  const ajuste = useMemo(() => {
    if (!ajustar || !inflacion.data || !analyticsAnual) return null
    return factoresPesosDeHoy(
      analyticsAnual.map((m) => m.periodo),
      inflacion.data,
      base
    )
  }, [ajustar, inflacion.data, analyticsAnual, base])

  const data = useMemo(() => {
    if (!analyticsAnual || analyticsAnual.length === 0) return []

    // Revierte para mostrar cronológicamente (más antiguos primero).
    return [...analyticsAnual].reverse().map((m) => {
      const factor = ajuste?.factores[m.periodo] ?? 1
      const fila = { periodo: formatMonthLabel(m.periodo), corto: mesCorto(m.periodo) }
      for (const s of SERIES) fila[s.clave] = Math.round((m[s.campo] || 0) * factor)
      return fila
    })
  }, [analyticsAnual, ajuste])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96 bg-gray-50 rounded-lg">
        <p className="text-gray-500">Cargando...</p>
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-96 bg-gray-50 rounded-lg">
        <p className="text-gray-400 text-sm">Sin histórico de períodos</p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-gray-900">Evolución Financiera (12 meses)</h3>
        <div role="group" aria-label="Moneda del gráfico" className="flex rounded-md ring-1 ring-gray-300 text-sm">
          <button
            type="button"
            aria-pressed={!ajustar}
            onClick={() => setAjustar(false)}
            className={`rounded-l-md px-3 py-1.5 ${!ajustar ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-50'}`}
          >
            Pesos de cada mes
          </button>
          <button
            type="button"
            aria-pressed={ajustar}
            onClick={() => setAjustar(true)}
            className={`rounded-r-md px-3 py-1.5 ${ajustar ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-50'}`}
          >
            Pesos de hoy
          </button>
        </div>
      </div>
      {ajustar && (
        <p className="mb-3 text-xs text-gray-600" role="status">
          {inflacion.isLoading && 'Buscando la inflación del INDEC...'}
          {inflacion.isError &&
            'No se pudo bajar la inflación del INDEC. Se muestran pesos de cada mes; probá de nuevo más tarde.'}
          {ajuste && (
            <>
              Montos ajustados por inflación (IPC del INDEC, vía{' '}
              <a
                href="https://argentinadatos.com"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                ArgentinaDatos
              </a>
              ) a pesos de {formatMonthLabel(base)}.
              {ajuste.estimados.length > 0 &&
                ` ${ajuste.estimados.map(nombreMes).join(' y ')} todavía no se publicó: se estima con la última inflación.`}
            </>
          )}
        </p>
      )}
      <ResponsiveContainer width="100%" height={350}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="corto" />
          <YAxis tickFormatter={(v) => compacto.format(v)} width={56} />
          <Tooltip
            labelFormatter={(_, filas) => filas?.[0]?.payload?.periodo ?? ''}
            formatter={(value) =>
              `$${value.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`
            }
          />
          <Legend />
          {SERIES.map((s) => (
            <Line
              key={s.clave}
              type="monotone"
              dataKey={s.clave}
              stroke={s.color}
              name={s.nombre}
              strokeWidth={2}
              dot={{ fill: s.color, r: 4 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
