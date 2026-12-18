import { useState } from 'react'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { Chips } from './Chips'
import { Campo, Texto } from './ui'

/** Fondo y categoria de la plantilla (donde se imputa un cargo que se repite). */
export function SelectorCategoria({
  categoriaId,
  onCambio,
}: {
  categoriaId: string
  onCambio: (categoriaId: string) => void
}) {
  const { data: plantilla } = useFondosPlantilla()
  const inicial =
    plantilla?.find((f) => (f.categorias_plantilla ?? []).some((c) => c.id === categoriaId))?.id ??
    ''
  const [elegido, setElegido] = useState<string | null>(null)
  const fondoId = elegido ?? inicial
  const fondo = plantilla?.find((f) => f.id === fondoId)

  if (!plantilla?.length) {
    return <Texto tenue>No hay fondos en la plantilla: creá uno desde Ajustes › Plantilla.</Texto>
  }
  return (
    <>
      <Campo etiqueta="Fondo">
        <Chips
          etiquetaAccesible="Fondo"
          opciones={plantilla.map((f) => ({ valor: f.id, etiqueta: f.nombre }))}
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
