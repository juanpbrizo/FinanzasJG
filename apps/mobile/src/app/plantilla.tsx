import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, ScrollView, TextInput, View } from 'react-native'
import { Redirect, Stack, router } from 'expo-router'
import { formatCurrency, periodoActual } from '@finanzasjg/core/formatters'
import {
  useCrearCategoriaPlantilla,
  useEliminarCategoriaPlantilla,
  useFondosPlantilla,
  useSincronizarFondos,
} from '@finanzasjg/core/presupuesto/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { MensajeError } from '../componentes/Formulario'
import { ListaTags } from '../componentes/ListaTags'
import { Boton, Cargando, Tarjeta, IconoTile, Texto, estilosCampo } from '../componentes/ui'
import { useIdentidadFondo } from '../lib/identidad'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { TIPOS_FONDO } from '../lib/tiposFondo'
import { useColores } from '../lib/tema'

/** Plantilla: los fondos y categorias con los que se arma cada mes. */
export default function PantallaPlantilla() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { session } = useAuth()
  const sinFondos = useSinFondos()
  const { data: fondos, isLoading } = useFondosPlantilla()
  const crearCategoria = useCrearCategoriaPlantilla()
  const eliminarCategoria = useEliminarCategoriaPlantilla()
  const sincronizar = useSincronizarFondos()
  const [nuevas, setNuevas] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (sinFondos)
    return (
      <>
        <Stack.Screen options={{ title: 'Tags' }} />
        <ListaTags />
      </>
    )

  const agregarCategoria = async (fondoId: string) => {
    const nombre = nuevas[fondoId]?.trim()
    if (!nombre) return
    setError(null)
    try {
      await crearCategoria.mutateAsync({ fondo_plantilla_id: fondoId, nombre })
      setNuevas((n) => ({ ...n, [fondoId]: '' }))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrarCategoria = async (id: string, nombre: string) => {
    if (!(await confirmar('Borrar categoría', `¿Borrar "${nombre}" de la plantilla?`, 'Borrar')))
      return
    setError(null)
    try {
      await eliminarCategoria.mutateAsync(id)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const aplicarAlMes = async () => {
    setError(null)
    setAviso(null)
    try {
      const nuevos = await sincronizar.mutateAsync(periodoActual())
      setAviso(
        nuevos
          ? `Listo: se agregaron ${nuevos} fondos al mes actual.`
          : 'El mes actual ya tenía todos los fondos de la plantilla.',
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Texto variante="chico" tenue>
        Cada mes nuevo se arma con estos fondos y categorías. Para usar un fondo nuevo desde ahora,
        tocá «Sumar fondos nuevos al mes actual», abajo de todo.
      </Texto>
      <Boton titulo="Nuevo fondo" icono="add" onPress={() => router.push('/plantilla-fondo')} />
      <MensajeError>{error}</MensajeError>
      {(fondos ?? []).map((f) => (
        <Tarjeta key={f.id}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Editar el fondo"
            onPress={() => router.push({ pathname: '/plantilla-fondo', params: { id: f.id } })}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, gap: 8 })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <IconoTile identidad={identidad(f.nombre)} tamano={36} />
              <Texto variante="subtitulo" style={{ flex: 1 }}>
                {f.nombre}
              </Texto>
              <Ionicons name="create-outline" size={20} color={c.textoSuave} />
            </View>
            <Texto variante="chico" tenue>
              {TIPOS_FONDO.find((t) => t.valor === f.tipo)?.etiqueta ?? f.tipo} · sugerido{' '}
              {formatCurrency(f.monto_sugerido)}
            </Texto>
          </Pressable>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(f.categorias_plantilla ?? []).map((cat) => (
              <Pressable
                key={cat.id}
                accessibilityRole="button"
                accessibilityLabel={`Borrar categoría ${cat.nombre}`}
                onPress={() => borrarCategoria(cat.id, cat.nombre)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderWidth: 1,
                  borderColor: c.borde,
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}
              >
                <Texto variante="chico">{cat.nombre}</Texto>
                <Ionicons name="close" size={14} color={c.textoSuave} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              accessibilityLabel={`Nueva categoría en ${f.nombre}`}
              value={nuevas[f.id] ?? ''}
              onChangeText={(v) => setNuevas((n) => ({ ...n, [f.id]: v }))}
              onSubmitEditing={() => agregarCategoria(f.id)}
              placeholder="Nueva categoría"
              placeholderTextColor={c.textoTenue}
              style={[estilosCampo(c), { flex: 1, paddingVertical: 8 }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Agregar categoría en ${f.nombre}`}
              onPress={() => agregarCategoria(f.id)}
              style={{ justifyContent: 'center', paddingHorizontal: 8 }}
            >
              <Ionicons name="add-circle" size={30} color={c.texto} />
            </Pressable>
          </View>
        </Tarjeta>
      ))}
      {!!fondos?.length && (
        <>
          <Boton
            secundario
            titulo={sincronizar.isPending ? 'Aplicando…' : 'Sumar fondos nuevos al mes actual'}
            desactivado={sincronizar.isPending}
            onPress={aplicarAlMes}
          />
          {aviso && <Texto tenue>{aviso}</Texto>}
        </>
      )}
    </ScrollView>
  )
}
