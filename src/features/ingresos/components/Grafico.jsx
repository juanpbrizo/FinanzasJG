import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatMonthLabel } from '@finanzasjg/core/formatters'
import { escala } from '@finanzasjg/core/ingresos/evolucion'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** '2026-11-01' -> 'nov 26' */
const mesCorto = (p) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(2, 4)}`

function Globo({ active, payload, label, series, formato }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md bg-white p-3 text-sm shadow-lg ring-1 ring-slate-200">
      <p className="mb-1 text-xs text-slate-500">{formatMonthLabel(label)}</p>
      {series.map((s) => {
        const valor = payload[0].payload[s.clave]
        return (
          <p key={s.clave} className="flex items-center gap-2 text-slate-700">
            <span aria-hidden="true" className="h-0.5 w-3" style={{ backgroundColor: s.color }} />
            <span className="font-semibold text-slate-900">
              {valor == null ? 'Sin dato' : formato(valor)}
            </span>
            {s.nombre}
          </p>
        )
      })}
    </div>
  )
}

/** Gráfico por mes: líneas para evoluciones, barras para montos sueltos. */
export default function Grafico({ titulo, datos, series, formato, formatoEje, barras = false }) {
  const Contenedor = barras ? BarChart : LineChart
  const valores = datos.flatMap((d) => series.map((s) => d[s.clave])).filter((v) => v != null)
  const marcas = escala(barras ? [0, ...valores] : valores)
  return (
    <figure aria-label={titulo}>
      {series.length > 1 && (
        <figcaption className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
          {series.map((s) => (
            <span key={s.clave} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-0.5 w-4" style={{ backgroundColor: s.color }} />
              {s.nombre}
            </span>
          ))}
        </figcaption>
      )}
      <ResponsiveContainer width="100%" height={260}>
        <Contenedor data={datos} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grilla)" />
          <XAxis
            dataKey="periodo"
            tickFormatter={mesCorto}
            tick={{ fill: 'var(--eje)', fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--grilla)' }}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={formatoEje}
            ticks={marcas}
            domain={[marcas[0], marcas[marcas.length - 1]]}
            tick={{ fill: 'var(--eje)', fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={64}
          />
          <Tooltip
            content={<Globo series={series} formato={formato} />}
            cursor={barras ? { fill: 'var(--grilla)', opacity: 0.5 } : { stroke: 'var(--eje)' }}
          />
          {series.map((s) =>
            barras ? (
              <Bar
                key={s.clave}
                dataKey={s.clave}
                fill={s.color}
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                isAnimationActive={false}
              />
            ) : (
              <Line
                key={s.clave}
                dataKey={s.clave}
                stroke={s.color}
                strokeWidth={2}
                dot={datos.length <= 12 ? { r: 3, fill: s.color, strokeWidth: 0 } : false}
                activeDot={{ r: 5 }}
                connectNulls
                isAnimationActive={false}
              />
            ),
          )}
        </Contenedor>
      </ResponsiveContainer>
    </figure>
  )
}
