import Button from '../../../components/ui/Button'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'

export default function EmptyState({ _periodo, onInitialize }) {
  const sinFondos = useSinFondos()
  return (
    <div className="flex min-h-96 items-center justify-center rounded-lg bg-slate-50 p-6">
      <div className="text-center">
        <h3 className="text-lg font-semibold text-slate-900">
          Este mes aún no ha sido inicializado
        </h3>
        <p className="mt-2 text-sm text-slate-600">
          {sinFondos
            ? 'Al armarlo se cargan tus ingresos fijos, tus tags y lo que se repite todos los meses.'
            : 'Crea una instancia de este periodo clonando tu plantilla de fondos y categorías.'}
        </p>
        <Button onClick={onInitialize} className="mt-4">
          {sinFondos ? 'Armar el mes' : 'Inicializar Mes desde Plantilla'}
        </Button>
      </div>
    </div>
  )
}
