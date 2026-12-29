import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { useCrearTag } from '@finanzasjg/core/tags/hooks'
import type { Tag } from '@finanzasjg/core/tags/tags'
import { useIdentidadFondo } from '../lib/identidad'
import { useColores } from '../lib/tema'
import { Chips } from './Chips'
import { Boton, Campo, Texto, estilosCampo } from './ui'

/** Campo para escribir un tag y crearlo. `onCreado` recibe lo que devuelve la base. */
export function NuevoTag({
  periodoId,
  onCreado,
}: {
  periodoId?: string
  onCreado?: (categoriaId: string, fondoId: string) => void
}) {
  const c = useColores()
  const crear = useCrearTag()
  const [nombre, setNombre] = useState('')

  const guardar = async () => {
    if (!nombre.trim() || crear.isPending) return
    try {
      const tag = await crear.mutateAsync({ nombre, periodoId })
      setNombre('')
      if (periodoId) onCreado?.(tag.categoria_mensual_id ?? '', tag.fondo_mensual_id ?? '')
      else onCreado?.(tag.categoria_plantilla_id, '')
    } catch {
      // El mensaje se muestra abajo.
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          accessibilityLabel="Nombre del tag nuevo"
          value={nombre}
          onChangeText={setNombre}
          onSubmitEditing={guardar}
          placeholder="Ej: Farmacia"
          placeholderTextColor={c.textoTenue}
          maxLength={40}
          style={[estilosCampo(c), { flex: 1 }]}
        />
        <Boton
          titulo={crear.isPending ? 'Creando…' : 'Crear'}
          variante="suave"
          desactivado={!nombre.trim() || crear.isPending}
          onPress={guardar}
        />
      </View>
      {crear.error && (
        <Texto variante="chico" style={{ color: c.errorTexto }}>
          {(crear.error as Error).message}
        </Texto>
      )}
    </View>
  )
}

/**
 * Elige el tag de un gasto, o lo crea ahi mismo. Con `periodoId` trabaja con las
 * categorias de ese mes; sin el, con las de la plantilla (cuotas, suscripciones).
 */
export function SelectorTag({
  tags,
  valor,
  onCambio,
  periodoId,
  desactivado,
}: {
  tags: Tag[]
  valor: string
  onCambio: (categoriaId: string, fondoId: string) => void
  periodoId?: string
  desactivado?: boolean
}) {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const [creando, setCreando] = useState(false)
  const abierto = creando || tags.length === 0

  return (
    <Campo etiqueta="Tag">
      {tags.length > 0 && (
        <Chips
          etiquetaAccesible="Tag"
          opciones={tags.map((t) => ({
            valor: t.id,
            etiqueta: t.etiqueta,
            identidad: identidad(t.nombre),
          }))}
          valor={valor}
          onCambio={(id) =>
            !desactivado && onCambio(id, tags.find((t) => t.id === id)?.fondoId ?? '')
          }
        />
      )}
      {!desactivado && abierto && (
        <NuevoTag
          periodoId={periodoId}
          onCreado={(categoriaId, fondoId) => {
            setCreando(false)
            onCambio(categoriaId, fondoId)
          }}
        />
      )}
      {!desactivado && !abierto && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setCreando(true)}
          hitSlop={6}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-start',
            gap: 6,
            minHeight: 40,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ionicons name="add-circle-outline" size={20} color={c.okTexto} />
          <Texto style={{ color: c.okTexto, fontWeight: '700' }}>Crear un tag nuevo</Texto>
        </Pressable>
      )}
    </Campo>
  )
}
