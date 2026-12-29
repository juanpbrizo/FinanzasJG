import { useState } from 'react'
import Selector from '../features/ahorro/components/Selector'
import Button from './ui/Button'
import { useCrearTag } from '@finanzasjg/core/tags/hooks'

/**
 * Elige el tag de un gasto, o lo crea ahi mismo.
 * Con `periodoId` trabaja con las categorias de ese mes; sin el, con las de la
 * plantilla (cuotas, suscripciones, reglas).
 * `onChange` recibe el id de la categoria y el del fondo que la guarda.
 */
export default function SelectorTag({ id, label = 'Tag', tags, value, onChange, periodoId }) {
  const crear = useCrearTag()
  const [nuevo, setNuevo] = useState(null)

  const guardar = async () => {
    if (!nuevo?.trim() || crear.isPending) return
    try {
      const tag = await crear.mutateAsync({ nombre: nuevo, periodoId })
      setNuevo(null)
      if (periodoId) onChange(tag.categoria_mensual_id, tag.fondo_mensual_id)
      else onChange(tag.categoria_plantilla_id, '')
    } catch {
      // El mensaje se muestra abajo.
    }
  }

  return (
    <div>
      <Selector
        id={id}
        label={label}
        value={value}
        onChange={(e) =>
          onChange(e.target.value, tags.find((t) => t.id === e.target.value)?.fondoId ?? '')
        }
        required
      >
        <option value="">Elegí un tag</option>
        {tags.map((t) => (
          <option key={t.id} value={t.id}>
            {t.etiqueta}
          </option>
        ))}
      </Selector>
      {nuevo === null ? (
        <button
          type="button"
          onClick={() => setNuevo('')}
          className="mt-1.5 text-sm font-medium text-slate-700 underline hover:text-slate-900"
        >
          Crear un tag nuevo
        </button>
      ) : (
        <div className="mt-2 flex gap-2">
          <input
            aria-label="Nombre del tag nuevo"
            placeholder="Ej: Farmacia"
            maxLength={40}
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            onKeyDown={(e) => {
              // Enter crea el tag, no guarda el gasto a medio cargar.
              if (e.key === 'Enter') {
                e.preventDefault()
                guardar()
              }
            }}
            autoFocus
            className="block w-full min-w-0 rounded-md border-0 px-3 py-2 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
          />
          <Button size="sm" onClick={guardar} disabled={!nuevo.trim()} isLoading={crear.isPending}>
            Crear
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setNuevo(null)}>
            Cancelar
          </Button>
        </div>
      )}
      {crear.error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {crear.error.message}
        </p>
      )}
    </div>
  )
}
