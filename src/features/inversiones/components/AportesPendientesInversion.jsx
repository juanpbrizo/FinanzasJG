import {
  useAportesPendientesInversion,
  useDescartarAporteInversion,
  useInversiones,
} from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import Button from '../../../components/ui/Button'

/** Aportes automáticos que no se hicieron al armar el mes. */
export default function AportesPendientesInversion({ periodoId, onInvertir }) {
  const { data: pendientes } = useAportesPendientesInversion(periodoId)
  const { data: inversiones } = useInversiones()
  const descartar = useDescartarAporteInversion()
  const filas = (pendientes ?? []).flatMap((aporte) => {
    const inversion = inversiones?.find((i) => i.id === aporte.inversionId)
    return inversion ? [{ aporte, inversion }] : []
  })
  if (!filas.length) return null

  return (
    <section className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <h2 className="font-semibold">Aportes a inversiones que quedaron pendientes</h2>
      <ul className="space-y-3">
        {filas.map(({ aporte, inversion }) => (
          <li key={inversion.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {inversion.nombre}: {formatEnMoneda(inversion.moneda, aporte.monto)}.{' '}
              {aporte.motivo === 'sin_cotizacion'
                ? 'Faltaba la cotización del dólar.'
                : 'No alcanzaba la plata al armar el mes.'}
            </span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => onInvertir(inversion, aporte.monto)}>
                Invertir ahora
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
