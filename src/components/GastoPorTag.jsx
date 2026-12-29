import { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { gastoPorTag } from '@finanzasjg/core/tags/tags'

/**
 * Lo gastado en el mes por tag (la categoria de cada gasto), de mayor a menor.
 * Si llega `onVer`, cada fila abre los gastos de ese tag.
 */
export default function GastoPorTag({ fondos, onVer, titulo = 'En qué se fue la plata' }) {
  const tags = useMemo(() => gastoPorTag(fondos), [fondos])
  const mayor = tags[0]?.total ?? 0

  return (
    <section
      aria-label={titulo}
      className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6"
    >
      <h3 className="text-lg font-semibold text-slate-900">{titulo}</h3>
      {tags.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          Todavía no hay gastos este mes. Cuando cargues uno con su tag, aparece acá.
        </p>
      ) : (
        <ul className="mt-3 space-y-1">
          {tags.map((t) => {
            const fila = (
              <>
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-900">{t.nombre}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-slate-600">{formatoPorcentaje(t.porcentaje)}</span>
                    <span className="font-semibold text-slate-900">{formatCurrency(t.total)}</span>
                    {onVer && <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />}
                  </span>
                </span>
                <span className="mt-1.5 block h-2 rounded-r bg-slate-100">
                  <span
                    className="block h-full rounded-r bg-sky-600"
                    style={{ width: mayor > 0 ? `${Math.max((t.total / mayor) * 100, 0.5)}%` : 0 }}
                  />
                </span>
              </>
            )
            return (
              <li key={t.clave}>
                {onVer ? (
                  <button
                    type="button"
                    onClick={() => onVer(t)}
                    title={`Ver ${t.cantidad} ${t.cantidad === 1 ? 'gasto' : 'gastos'}`}
                    className="block w-full rounded-md px-2 py-2 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
                  >
                    {fila}
                  </button>
                ) : (
                  <div className="px-2 py-2">{fila}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

const formatoPorcentaje = (n) => (n > 0 && n < 1 ? 'menos de 1 %' : `${Math.round(n)} %`)
