import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import {
  useActualizarFondoPlantilla,
  useCrearFondoPlantilla,
  useEliminarFondoPlantilla,
  useFondosPlantilla,
} from '@finanzasjg/core/presupuesto/hooks'
import { Chips } from '../componentes/Chips'
import { CampoTexto, Formulario, MensajeError, montoParaEditar } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { leerMonto } from '../lib/monto'
import { TIPOS_FONDO, type TipoFondo } from '../lib/tiposFondo'

type Fondo = NonNullable<ReturnType<typeof useFondosPlantilla>['data']>[number]

export default function PantallaFondoPlantilla() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: fondos, isLoading } = useFondosPlantilla()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = id ? fondos?.find((f) => f.id === id) : undefined
  if (id && !original)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró el fondo.
      </Texto>
    )
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Editar fondo' : 'Nuevo fondo' }} />
      <FormularioFondo original={original} />
    </>
  )
}

function FormularioFondo({ original }: { original?: Fondo }) {
  const crear = useCrearFondoPlantilla()
  const actualizar = useActualizarFondoPlantilla()
  const eliminar = useEliminarFondoPlantilla()
  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [monto, setMonto] = useState(montoParaEditar(original?.monto_sugerido))
  const [tipo, setTipo] = useState<TipoFondo>(original?.tipo ?? 'gasto')
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    const montoSugerido = monto ? leerMonto(monto) : 0
    if (!nombre.trim()) return setError('Falta el nombre.')
    if (!Number.isFinite(montoSugerido) || montoSugerido < 0) {
      return setError('El monto sugerido no puede ser negativo.')
    }
    const datos = { nombre: nombre.trim(), monto_sugerido: montoSugerido, tipo }
    try {
      if (original) await actualizar.mutateAsync({ fondoId: original.id, payload: datos })
      else await crear.mutateAsync(datos)
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      'Eliminar fondo',
      `¿Eliminar ${original.nombre} y sus categorías de la plantilla? Los meses ya armados no cambian.`,
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      <CampoTexto
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Casa, Auto…"
      />
      <CampoTexto
        etiqueta="Monto sugerido por mes"
        value={monto}
        onChangeText={setMonto}
        keyboardType="decimal-pad"
        placeholder="0"
      />
      <Campo etiqueta="Tipo">
        <Chips
          etiquetaAccesible="Tipo"
          opciones={[...TIPOS_FONDO]}
          valor={tipo}
          onCambio={(v) => setTipo(v as TipoFondo)}
        />
      </Campo>
      <MensajeError>{error}</MensajeError>
      <Boton
        titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear fondo'}
        desactivado={ocupado}
        onPress={guardar}
      />
      {original && (
        <Boton titulo="Eliminar fondo" secundario desactivado={ocupado} onPress={borrar} />
      )}
    </Formulario>
  )
}
