import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { useConfirm } from '../../../components/ui/confirmContext'
import { periodoActual } from '@finanzasjg/core/formatters'
import {
  useEliminarCategoriaPlantilla,
  useFondosPlantilla,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { useCrearTag } from '@finanzasjg/core/tags/hooks'
import { tagsDePlantilla } from '@finanzasjg/core/tags/tags'

/** Sin fondos: los tags que se ofrecen al cargar un gasto. */
export default function TagsConfig({ onAviso }) {
  const confirm = useConfirm()
  const { data: fondos } = useFondosPlantilla()
  const { data: mes } = usePeriodo(periodoActual())
  const crear = useCrearTag()
  const eliminar = useEliminarCategoriaPlantilla()
  const [nombre, setNombre] = useState('')
  const tags = tagsDePlantilla(fondos)

  const fallo = (err) =>
    onAviso({ variant: 'error', message: err?.message ?? 'La operación falló' })

  const agregar = (e) => {
    e.preventDefault()
    crear.mutate(
      // Si el mes esta abierto, el tag ya queda listo para usar.
      { nombre, periodoId: mes && mes.estado !== 'cerrado' ? mes.id : undefined },
      {
        onSuccess: () => {
          setNombre('')
          onAviso({ variant: 'success', message: 'Tag guardado' })
        },
        onError: fallo,
      },
    )
  }

  const borrar = async (tag) => {
    const ok = await confirm({
      titulo: 'Eliminar tag',
      mensaje: `¿Eliminar «${tag.etiqueta}»? Los gastos que ya lo tienen no cambian.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (ok) eliminar.mutate(tag.id, { onError: fallo })
  }

  return (
    <section aria-labelledby="tus-tags" className="space-y-4">
      <div>
        <h2 id="tus-tags" className="text-xl font-bold text-slate-900">
          Tags
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Dicen de qué es cada gasto y arman tus gráficos. También podés crearlos al cargar un
          gasto.
        </p>
      </div>
      <form onSubmit={agregar} className="flex items-end gap-3">
        <Input
          id="tag-nombre"
          label="Tag nuevo"
          placeholder="Ej: Farmacia"
          maxLength={40}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          required
        />
        <Button type="submit" isLoading={crear.isPending}>
          Agregar
        </Button>
      </form>
      {tags.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          Todavía no tenés tags. Creá uno para tu primer gasto.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
          {tags.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2">
              <span className="text-sm text-slate-900">{t.etiqueta}</span>
              <button
                type="button"
                onClick={() => borrar(t)}
                disabled={eliminar.isPending}
                aria-label={`Eliminar el tag ${t.etiqueta}`}
                className="rounded p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
