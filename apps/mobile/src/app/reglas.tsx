import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Redirect, Stack } from 'expo-router'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { useEliminarRegla, useGuardarRegla, useReglas } from '@finanzasjg/core/reglas/hooks'
import { Chips } from '../componentes/Chips'
import { CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { useColores } from '../lib/tema'

/** F5: reglas que eligen la categoria de un gasto segun su descripcion. */
export default function PantallaReglas() {
  const c = useColores()
  const { session } = useAuth()
  const { data: reglas, isLoading } = useReglas()
  const { data: fondos } = useFondosPlantilla()
  const guardar = useGuardarRegla()
  const eliminar = useEliminarRegla()
  const [patron, setPatron] = useState('')
  const [fondoId, setFondoId] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const fondo = fondos?.find((f) => f.id === fondoId)
  const agregar = async () => {
    setError(null)
    try {
      await guardar.mutateAsync({ patron, categoriaPlantillaId: categoriaId })
      setPatron('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      <Stack.Screen options={{ title: 'Reglas de categorías' }} />
      <Texto tenue>
        Si la descripción de un gasto contiene el texto, se elige sola la categoría. También podés
        crearlas al cargar un gasto con «Usar siempre esta categoría».
      </Texto>
      <CampoTexto
        etiqueta="Si la descripción contiene"
        value={patron}
        onChangeText={setPatron}
        placeholder="uber, farmacia, coto…"
        autoCapitalize="none"
      />
      <Campo etiqueta="Fondo">
        <Chips
          etiquetaAccesible="Fondo"
          opciones={(fondos ?? []).map((f) => ({ valor: f.id, etiqueta: f.nombre }))}
          valor={fondoId}
          onCambio={(v) => {
            setFondoId(v)
            setCategoriaId('')
          }}
        />
      </Campo>
      {fondo && (
        <Campo etiqueta="Categoría">
          <Chips
            etiquetaAccesible="Categoría"
            opciones={(fondo.categorias_plantilla ?? []).map((cat) => ({
              valor: cat.id,
              etiqueta: cat.nombre,
            }))}
            valor={categoriaId}
            onCambio={setCategoriaId}
          />
        </Campo>
      )}
      <MensajeError>{error}</MensajeError>
      <Boton
        titulo={guardar.isPending ? 'Guardando…' : 'Agregar regla'}
        desactivado={guardar.isPending}
        onPress={agregar}
      />
      {!!reglas?.length && (
        <Tarjeta>
          {reglas.map((r) => (
            <View
              key={r.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}
            >
              <Texto style={{ flex: 1 }}>
                «{r.patron}» → {r.fondo} › {r.categoria}
              </Texto>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Borrar la regla ${r.patron}`}
                hitSlop={8}
                onPress={() => eliminar.mutate(r.id)}
              >
                <Texto style={{ color: c.peligro }}>Borrar</Texto>
              </Pressable>
            </View>
          ))}
        </Tarjeta>
      )}
    </Formulario>
  )
}
