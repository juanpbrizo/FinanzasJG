import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { periodoActual } from '@finanzasjg/core/formatters'
import {
  useEliminarCategoriaPlantilla,
  useFondosPlantilla,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { tagsDePlantilla, type Tag } from '@finanzasjg/core/tags/tags'
import { confirmar } from '../lib/confirmar'
import { useIdentidadFondo } from '../lib/identidad'
import { useColores } from '../lib/tema'
import { Formulario, MensajeError } from './Formulario'
import { NuevoTag } from './SelectorTag'
import { Campo, IconoTile, Separador, Tarjeta, Texto } from './ui'

/** Sin fondos: los tags que se ofrecen al cargar un gasto. */
export function ListaTags() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { data: fondos } = useFondosPlantilla()
  const { data: mes } = usePeriodo(periodoActual())
  const eliminar = useEliminarCategoriaPlantilla()
  const [error, setError] = useState<string | null>(null)
  const tags = tagsDePlantilla(fondos)

  const borrar = async (tag: Tag) => {
    const ok = await confirmar(
      'Borrar tag',
      `¿Borrar «${tag.etiqueta}»? Los gastos que ya lo tienen no cambian.`,
      'Borrar',
    )
    if (!ok) return
    setError(null)
    try {
      await eliminar.mutateAsync(tag.id)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      <Texto tenue>
        Dicen de qué es cada gasto y arman tus gráficos. También podés crearlos al cargar un gasto.
      </Texto>
      <Campo etiqueta="Tag nuevo">
        {/* Si el mes está abierto, el tag ya queda listo para usar. */}
        <NuevoTag periodoId={mes && mes.estado !== 'cerrado' ? mes.id : undefined} />
      </Campo>
      <MensajeError>{error}</MensajeError>
      {tags.length > 0 && (
        <Tarjeta style={{ paddingVertical: 6, gap: 0 }}>
          {tags.map((t, i) => (
            <View key={t.id}>
              {i > 0 && <Separador />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
                <IconoTile identidad={identidad(t.nombre)} tamano={34} />
                <Texto style={{ flex: 1, fontWeight: '700' }}>{t.etiqueta}</Texto>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Borrar el tag ${t.etiqueta}`}
                  hitSlop={10}
                  onPress={() => borrar(t)}
                >
                  <Ionicons name="trash-outline" size={20} color={c.textoSuave} />
                </Pressable>
              </View>
            </View>
          ))}
        </Tarjeta>
      )}
    </Formulario>
  )
}
