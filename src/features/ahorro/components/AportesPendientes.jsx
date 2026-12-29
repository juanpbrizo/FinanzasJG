import {
  useAportesPendientes,
  useDescartarAporte,
  useFrascos,
} from '@finanzasjg/core/frascos/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import Button from '../../../components/ui/Button'

/** Aportes automáticos que no se hicieron al armar el mes. */
export default function AportesPendientes({ periodoId, onGuardar }) {
  const { data: pendientes } = useAportesPendientes(periodoId)
  const { data: frascos } = useFrascos()
  const descartar = useDescartarAporte()
  const filas = (pendientes ?? []).flatMap((aporte) => {
    const frasco = frascos?.find((f) => f.id === aporte.frascoId)
    return frasco ? [{ aporte, frasco }] : []
  })
  if (!filas.length) return null

  return (
    <section className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <h2 className="font-semibold">Aportes a frascos que quedaron pendientes</h2>
      <ul className="space-y-3">
        {filas.map(({ aporte, frasco }) => (
          <li key={frasco.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {frasco.nombre}: {formatEnMoneda(frasco.moneda, aporte.monto)}.{' '}
              {aporte.motivo === 'sin_cotizacion'
                ? 'Faltaba la cotización del dólar.'
                : 'No alcanzaba la plata al armar el mes.'}
            </span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => onGuardar(frasco, aporte.monto)}>
                Guardar ahora
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => descartar.mutate(aporte)}
                disabled={descartar.isPending}
              >
                Este mes no
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {descartar.error && <p className="text-red-700">{descartar.error.message}</p>}
    </section>
  )
}
