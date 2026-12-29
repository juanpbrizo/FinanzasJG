import { useState } from 'react'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDePlantilla } from '@finanzasjg/core/tags/tags'
import { Chips } from './Chips'
import { useIdentidadFondo } from '../lib/identidad'
import { SelectorTag } from './SelectorTag'
import { Campo, Texto } from './ui'

/** Fondo y categoria de la plantilla (donde se imputa un cargo que se repite); sin fondos, el tag. */
export function SelectorCategoria({
  categoriaId,
  onCambio,
}: {
  categoriaId: string
  onCambio: (categoriaId: string) => void
}) {
  const { data: plantilla } = useFondosPlantilla()
  const identidad = useIdentidadFondo()
  const inicial =
    plantilla?.find((f) => (f.categorias_plantilla ?? []).some((c) => c.id === categoriaId))?.id ??
    ''
  const sinFondos = useSinFondos()
  const [elegido, setElegido] = useState<string | null>(null)
  const fondoId = elegido ?? inicial
  const fondo = plantilla?.find((f) => f.id === fondoId)

  if (sinFondos) {
    return (
      <SelectorTag
        tags={tagsDePlantilla(plantilla, categoriaId)}
        valor={categoriaId}
        onCambio={onCambio}
      />
    )
  }
  if (!plantilla?.length) {
    return <Texto tenue>Todavía no hay fondos: creá uno en Ajustes › Fondos y categorías.</Texto>
  }
  return (
    <>
      <Campo etiqueta="Fondo">
        <Chips
          etiquetaAccesible="Fondo"
          opciones={plantilla.map((f) => ({
            valor: f.id,
            etiqueta: f.nombre,
            identidad: identidad(f.nombre),
          }))}
          valor={fondoId}
          onCambio={(v) => {
            setElegido(v)
            onCambio('')
          }}
        />
      </Campo>
      {fondo && (
        <Campo etiqueta="Categoría">
          <Chips
            etiquetaAccesible="Categoría"
            opciones={(fondo.categorias_plantilla ?? []).map((c) => ({
              valor: c.id,
              etiqueta: c.nombre,
            }))}
            valor={categoriaId}
            onCambio={onCambio}
          />
        </Campo>
      )}
    </>
  )
}
