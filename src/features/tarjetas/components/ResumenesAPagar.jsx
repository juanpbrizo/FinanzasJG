import { useState } from 'react'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { formatCurrency, formatDate, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useMarcarResumenPagado, useResumenesAPagar } from '@finanzasjg/core/tarjetas/hooks'

const ETIQUETA_TIPO = { cuota: 'Cuota', suscripcion: 'Suscripción', consumo: 'Un pago' }

function Resumen({ resumen, titulo }) {
  const [abierto, setAbierto] = useState(false)
  const marcar = useMarcarResumenPagado()
  if (!resumen) return null
  const alternar = () =>
    marcar.mutate({
      tarjetaId: resumen.tarjeta.id,
      periodoPago: resumen.periodoPago,
      pagado: !resumen.pagado,
    })
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{titulo}</p>
          <p className="text-sm text-slate-600">
            Vence el {formatDate(resumen.vencimiento)} · {resumen.cargos.length}{' '}
            {resumen.cargos.length === 1 ? 'cargo' : 'cargos'}
          </p>
        </div>
        <span
          className={`flex items-center gap-2 text-lg font-bold ${
            resumen.pagado ? 'text-slate-400 line-through' : 'text-slate-900'
          }`}
        >
          {formatCurrency(resumen.total)}
          {abierto ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={alternar}
          disabled={marcar.isPending}
          aria-pressed={resumen.pagado}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ring-1 disabled:opacity-50 ${
            resumen.pagado
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
          }`}
        >
          {resumen.pagado && <Check className="h-3.5 w-3.5" />}
          {resumen.pagado ? 'Pagado' : 'Marcar como pagado'}
        </button>
        {marcar.error && <span className="text-xs text-red-700">{marcar.error.message}</span>}
      </div>
      {abierto && (
        <ul className="divide-y divide-slate-100 rounded-md bg-slate-50 px-3 text-sm">
          {resumen.cargos.map((c) => (
            <li key={c.id} className="flex justify-between gap-3 py-2">
              <span className="text-slate-800">
                {c.descripcion}
                {c.cuota ? ` (${c.cuota})` : ''}
                <span className="ml-2 text-xs text-slate-500">{ETIQUETA_TIPO[c.tipo]}</span>
              </span>
              <span className="text-slate-900">{formatCurrency(c.monto)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * F4: lo que hay que pagar de cada tarjeta en su proximo vencimiento: cuotas,
 * suscripciones y consumos en un pago.
 */
export default function ResumenesAPagar() {
  const { data, isLoading, error } = useResumenesAPagar()
  if (isLoading) return null
  if (error) {
    return (
      <p className="text-sm text-red-700">No se pudieron calcular los resúmenes: {error.message}</p>
    )
  }
  const conResumen = (data ?? []).filter((r) => r.proximo)
  if (!conResumen.length) return null

  return (
    <section aria-labelledby="resumenes-a-pagar">
      <h2 id="resumenes-a-pagar" className="mb-4 text-xl sm:text-2xl font-bold text-slate-900">
        Resúmenes a pagar
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {conResumen.map(({ tarjeta, proximo, siguiente }) => (
          <div
            key={tarjeta.id}
            className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200"
          >
            <h3 className="font-semibold text-slate-900">{tarjeta.nombre}</h3>
            <Resumen
              resumen={proximo}
              titulo={`Próximo: ${formatMonthLabel(proximo.periodoPago)}`}
            />
            {siguiente && (
              <Resumen
                resumen={siguiente}
                titulo={`Siguiente: ${formatMonthLabel(siguiente.periodoPago)}`}
              />
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Incluye cuotas, suscripciones y gastos con crédito en un pago que tengan la tarjeta elegida.
      </p>
    </section>
  )
}
