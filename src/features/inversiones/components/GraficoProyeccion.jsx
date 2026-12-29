import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCompacto, formatProyectado } from '@finanzasjg/core/inversiones/calcular'

// Los colores estan en index.css: cambian con el tema.
const TRAZOS = {
  estimada: { color: 'var(--curva-1)' },
  real: { color: 'var(--curva-2)', dash: '7 4' },
  a: { color: 'var(--curva-1)' },
  b: { color: 'var(--curva-3)', dash: '7 4' },
  puesto: { color: 'var(--curva-base)', dash: '2 4' },
}

function Muestra({ clave }) {
  const { color, dash } = TRAZOS[clave]
  return (
    <svg width="24" height="8" aria-hidden="true" className="shrink-0">
      <line x1="0" y1="4" x2="24" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dash} />
    </svg>
  )
}

function Detalle({ active, payload, label, lineas, moneda }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md bg-white p-3 text-sm text-slate-700 shadow-lg ring-1 ring-slate-200">
      <p className="mb-1 font-medium text-slate-900">
        {label === 0 ? 'Hoy' : `En ${label} ${label === 1 ? 'año' : 'años'}`}
      </p>
      {lineas.map((l) => (
        <p key={l.clave} className="flex items-center gap-2">
          <Muestra clave={l.clave} />
          <span className="grow">{l.nombre}</span>
          <strong className="text-slate-900">
            {formatProyectado(moneda, payload[0].payload[l.clave])}
          </strong>
        </p>
      ))}
    </div>
  )
}

/** Curvas de interés compuesto, año por año, con los mismos números en una tabla. */
export default function GraficoProyeccion({ curvas, moneda, mostrarPuesto = true }) {
  const lineas = [
    ...curvas,
    ...(mostrarPuesto ? [{ clave: 'puesto', nombre: 'Lo que ponés', puntos: null }] : []),
  ]
  const filas = curvas[0].puntos.map((p, i) => ({
    anio: p.anio,
    puesto: p.puesto,
    ...Object.fromEntries(curvas.map((c) => [c.clave, c.puntos[i].total])),
  }))
  const anios = filas.length - 1
  const salto = anios <= 5 ? 1 : anios <= 25 ? 5 : 10

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
        {lineas.map((l) => (
          <li key={l.clave} className="flex items-center gap-2">
            <Muestra clave={l.clave} />
            {l.nombre}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={filas} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--curva-grilla)" vertical={false} />
          <XAxis
            dataKey="anio"
            type="number"
            domain={[0, anios]}
            ticks={filas.map((f) => f.anio).filter((a) => a % salto === 0)}
            tickFormatter={(a) => (a === 0 ? 'Hoy' : `${a} a.`)}
            tick={{ fill: 'var(--curva-texto)', fontSize: 12 }}
            stroke="var(--curva-grilla)"
          />
          <YAxis
            width={84}
            tickFormatter={(v) => formatCompacto(moneda, v).replaceAll(' ', '\u00a0')}
            tick={{ fill: 'var(--curva-texto)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<Detalle lineas={lineas} moneda={moneda} />} />
          {lineas.map((l) => (
            <Line
              key={l.clave}
              dataKey={l.clave}
              name={l.nombre}
              type="monotone"
              stroke={TRAZOS[l.clave].color}
              strokeDasharray={TRAZOS[l.clave].dash}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <details className="text-sm">
        <summary className="cursor-pointer text-slate-600">Ver los números año por año</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-right">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="py-1 pr-3 text-left font-medium">Año</th>
                {lineas.map((l) => (
                  <th key={l.clave} className="px-3 py-1 font-medium">
                    {l.nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.anio} className="border-b border-slate-100 text-slate-800">
                  <td className="py-1 pr-3 text-left">{f.anio === 0 ? 'Hoy' : f.anio}</td>
                  {lineas.map((l) => (
                    <td key={l.clave} className="whitespace-nowrap px-3 py-1">
                      {formatProyectado(moneda, f[l.clave])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
