import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import Button from '../../../components/ui/Button'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDePlantilla } from '@finanzasjg/core/tags/tags'
import { formatCurrency } from '@finanzasjg/core/formatters'
import {
  useAsignarCategoriaCargo,
  useCargosSinCategoria,
  useFondosPlantilla,
} from '@finanzasjg/core/presupuesto/hooks'

/**
 * Avisa de suscripciones y compras en cuotas sin categoría: la base no puede
 * imputarlas a ningún mes, así que no aparecen en el presupuesto.
 * Permite asignarles una categoría ahí mismo. Después hay que sincronizar el mes.
 */
export default function AvisoCargosSinCategoria() {
  const { data: cargos } = useCargosSinCategoria()
  const { data: fondos } = useFondosPlantilla()
  const sinFondos = useSinFondos()

  if (!cargos || cargos.length === 0) return null

  const categorias = sinFondos
    ? tagsDePlantilla(fondos).map((t) => ({ id: t.id, label: t.etiqueta }))
    : (fondos ?? []).flatMap((fondo) =>
        (fondo.categorias_plantilla ?? []).map((c) => ({
          id: c.id,
          label: `${c.nombre} (${fondo.nombre})`,
        })),
      )

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <div className="flex gap-2">
        <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-600" />
        <div className="flex-1 space-y-3">
          <p>
            <strong>
              {cargos.length === 1
                ? '1 cargo de tarjeta no se está cobrando'
                : `${cargos.length} cargos de tarjeta no se están cobrando`}
            </strong>{' '}
            porque no tienen {sinFondos ? 'tag' : 'categoría'}. Asignales{' '}
            {sinFondos ? 'uno' : 'una'} y después tocá «
            {sinFondos ? 'Actualizar mes' : 'Sincronizar Fondos'}».
          </p>
          <ul className="space-y-2">
            {cargos.map((cargo) => (
              <FilaCargo
                key={`${cargo.tipo}-${cargo.id}`}
                cargo={cargo}
                categorias={categorias}
                sinFondos={sinFondos}
              />
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function FilaCargo({ cargo, categorias, sinFondos }) {
  const [categoriaId, setCategoriaId] = useState('')
  const [error, setError] = useState(null)
  const asignar = useAsignarCategoriaCargo()

  const handleAsignar = async () => {
    setError(null)
    try {
      await asignar.mutateAsync({
        tipo: cargo.tipo,
        id: cargo.id,
        categoriaPlantillaId: categoriaId,
      })
    } catch (err) {
      setError(err?.message ?? 'No se pudo asignar la categoría')
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1">
        {cargo.tipo === 'suscripcion' ? 'Suscripción' : 'Compra en cuotas'}:{' '}
        <strong>{cargo.descripcion}</strong> ({formatCurrency(cargo.monto)})
      </span>
      <select
        aria-label={`${sinFondos ? 'Tag' : 'Categoría'} para ${cargo.descripcion}`}
        value={categoriaId}
        onChange={(e) => setCategoriaId(e.target.value)}
        className="rounded border border-amber-300 bg-white px-2 py-1 text-slate-900"
      >
        <option value="">{sinFondos ? 'Elegí un tag' : 'Elegí una categoría'}</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        onClick={handleAsignar}
        disabled={!categoriaId || asignar.isPending}
        isLoading={asignar.isPending}
      >
        Asignar
      </Button>
      {error && <span className="w-full text-red-700">{error}</span>}
    </li>
  )
}
