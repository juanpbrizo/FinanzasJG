import { TrendingDown, TrendingUp } from 'lucide-react'
import { useComparacionMeses } from '@finanzasjg/core/analisis/hooks'
import { ritmoDeFondosDeGasto } from '@finanzasjg/core/analisis/ritmo'
import { formatCurrency } from '@finanzasjg/core/formatters'

const ESTILO_RITMO = {
  bien: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  justo: 'border-amber-200 bg-amber-50 text-amber-900',
  pasado: 'border-red-200 bg-red-50 text-red-900',
}

function Variacion({ valor }) {
  if (valor === null) return <span className="text-slate-400">—</span>
  const sube = valor > 0
  const Icono = sube ? TrendingUp : TrendingDown
  return (
    <span
      className={`inline-flex items-center gap-1 ${sube ? 'text-red-700' : 'text-emerald-700'}`}
    >
      <Icono className="h-3.5 w-3.5" aria-hidden="true" />
      {sube ? '+' : ''}
      {Math.round(valor)} %
    </span>
  )
}

/**
 * A1 y A2: ritmo de gasto del mes (proyeccion a fin de mes) y comparacion por
 * fondo contra el mes anterior a la misma altura y el promedio de 3 meses.
 */
export default function AnalisisMes({ periodo, fondos }) {
  const { data: comparacion } = useComparacionMeses(periodo)
  const ritmo = ritmoDeFondosDeGasto(fondos, periodo)
  const enCurso = ritmo && ritmo.dia < ritmo.dias
  const hayHistoria = comparacion?.some((f) => f.anteriorTotal > 0 || f.promedio > 0)

  if (!enCurso && !hayHistoria) return null

  return (
    <section aria-labelledby="analisis-mes" className="space-y-3">
      <h3 id="analisis-mes" className="text-lg font-semibold text-slate-900">
        Cómo venís este mes
      </h3>

      {enCurso && (
        <div className={`rounded-lg border p-4 text-sm ${ESTILO_RITMO[ritmo.estado]}`}>
          <p>
            Vas por el día {ritmo.dia} de {ritmo.dias}. A este ritmo terminás el mes gastando{' '}
            <strong>{formatCurrency(ritmo.proyectado)}</strong> (
            {Math.round(ritmo.porcentajeProyectado)} % de lo presupuestado para gastos).
          </p>
          <p className="mt-1">
            Para no pasarte podés gastar <strong>{formatCurrency(ritmo.porDiaDisponible)}</strong>{' '}
            por día hasta fin de mes.
          </p>
        </div>
      )}

      {hayHistoria && (
        <div className="overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
          <table className="w-full text-sm">
            <caption className="sr-only">Gasto por fondo comparado con meses anteriores</caption>
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-3 py-2">Fondo</th>
                <th className="px-3 py-2 text-right">Este mes</th>
                <th className="px-3 py-2 text-right">
                  Mes anterior{enCurso ? ' a esta altura' : ''}
                </th>
                <th className="px-3 py-2 text-right">Cambio</th>
                <th className="px-3 py-2 text-right">Promedio 3 meses</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparacion.map((f) => (
                <tr key={f.fondo}>
                  <td className="px-3 py-2 font-medium text-slate-900">{f.fondo}</td>
                  <td className="px-3 py-2 text-right">{formatCurrency(f.actual)}</td>
                  <td className="px-3 py-2 text-right text-slate-600">
                    {formatCurrency(f.anteriorAMismaAltura)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Variacion valor={f.variacion} />
                  </td>
                  <td className="px-3 py-2 text-right text-slate-600">
                    {formatCurrency(f.promedio)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
