import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDePlantilla } from '@finanzasjg/core/tags/tags'
import { useEliminarRegla, useGuardarRegla, useReglas } from '@finanzasjg/core/reglas/hooks'

/**
 * F5: reglas que eligen la categoria de un gasto segun su descripcion.
 * Tambien se crean al cargar un gasto con "Usar siempre esta categoria".
 */
export default function ReglasCategoria({ onAviso }) {
  const { data: reglas, isLoading, error } = useReglas()
  const { data: fondos } = useFondosPlantilla()
  const guardar = useGuardarRegla()
  const sinFondos = useSinFondos()
  const eliminar = useEliminarRegla()
  const [patron, setPatron] = useState('')
  const [categoriaId, setCategoriaId] = useState('')

  const enviar = (e) => {
    e.preventDefault()
    guardar.mutate(
      { patron, categoriaPlantillaId: categoriaId },
      {
        onSuccess: () => {
          setPatron('')
          onAviso?.({ variant: 'success', message: 'Regla guardada' })
        },
      },
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Reglas de {sinFondos ? 'tags' : 'categorías'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Si la descripción de un gasto contiene el texto, se elige{' '}
          {sinFondos ? 'solo el tag' : 'sola la categoría'} (sin importar mayúsculas ni acentos). Si
          dos reglas coinciden gana la más larga: «uber eats» le gana a «uber».
        </p>
      </div>

      <form
        onSubmit={enviar}
        className="grid gap-3 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <Input
          id="regla-patron"
          label="Si la descripción contiene"
          placeholder="uber, farmacia, coto…"
          value={patron}
          onChange={(e) => setPatron(e.target.value)}
          required
        />
        <div>
          <label
            htmlFor="regla-categoria"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            {sinFondos ? 'Va con el tag' : 'Va a la categoría'}
          </label>
          <select
            id="regla-categoria"
            className="block w-full rounded-md border-0 px-3 py-2.5 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300"
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            required
          >
            <option value="">{sinFondos ? 'Elegí un tag' : 'Elegí una categoría'}</option>
            {sinFondos &&
              tagsDePlantilla(fondos).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.etiqueta}
                </option>
              ))}
            {(sinFondos ? [] : (fondos ?? [])).map((f) => (
              <optgroup key={f.id} label={f.nombre}>
                {(f.categorias_plantilla ?? [])
                  .filter((c) => c.activo !== false)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={guardar.isPending}>
          Agregar
        </Button>
        {guardar.error && (
          <p className="text-sm text-red-700 sm:col-span-3">{guardar.error.message}</p>
        )}
      </form>

      {isLoading && <p className="text-sm text-slate-500">Cargando...</p>}
      {error && <p className="text-sm text-red-700">{error.message}</p>}
      {reglas?.length === 0 && (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          Todavía no hay reglas. También podés crearlas al cargar un gasto, tildando «Usar siempre
          {sinFondos ? 'este tag' : 'esta categoría'}».
        </p>
      )}
      {reglas?.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
          {reglas.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-sm text-slate-800">
                «{r.patron}» → {sinFondos ? r.categoria : `${r.fondo} › ${r.categoria}`}
              </span>
              <button
                type="button"
                onClick={() => eliminar.mutate(r.id)}
                disabled={eliminar.isPending}
                aria-label={`Borrar la regla ${r.patron}`}
                className="rounded p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
