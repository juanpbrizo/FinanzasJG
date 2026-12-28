import { useState } from 'react'
import { View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import {
  useActualizarTarjeta,
  useCrearTarjeta,
  useEliminarTarjeta,
  useTarjetas,
} from '@finanzasjg/core/tarjetas/hooks'
import { CampoMonto, CampoTexto, Formulario, MensajeError } from '../../componentes/Formulario'
import { useAviso } from '../../componentes/Aviso'
import { Boton, Cargando, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { leerMonto, montoParaEditar } from '../../lib/monto'

type Tarjeta = NonNullable<ReturnType<typeof useTarjetas>['data']>[number]

/** Alta, edicion y baja de una tarjeta de credito. */
export default function PantallaEditarTarjeta() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: tarjetas, isLoading } = useTarjetas()

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = id ? tarjetas?.find((t) => t.id === id) : undefined
  if (id && !original)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró la tarjeta.
      </Texto>
    )

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Editar tarjeta' : 'Nueva tarjeta' }} />
      <FormularioTarjeta original={original} />
    </>
  )
}

function FormularioTarjeta({ original }: { original?: Tarjeta }) {
  const crear = useCrearTarjeta()
  const actualizar = useActualizarTarjeta()
  const eliminar = useEliminarTarjeta()
  const avisar = useAviso()
  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [limite, setLimite] = useState(montoParaEditar(original?.limite_total))
  const [cierre, setCierre] = useState(original ? String(original.dia_cierre) : '')
  const [vencimiento, setVencimiento] = useState(original ? String(original.dia_vencimiento) : '')
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    const datos = {
      nombre: nombre.trim(),
      limite_total: leerMonto(limite || '0'),
      dia_cierre: parseInt(cierre, 10),
      dia_vencimiento: parseInt(vencimiento, 10),
    }
    try {
      if (original) {
        // Misma validacion que al crear, que la hace la API.
        if (!datos.nombre) throw new Error('El nombre de la tarjeta es obligatorio')
        for (const [campo, dia] of [
          ['cierre', datos.dia_cierre],
          ['vencimiento', datos.dia_vencimiento],
        ] as const) {
          if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
            throw new Error(`El día de ${campo} debe ser un entero entre 1 y 31`)
          }
        }
        if (!Number.isFinite(datos.limite_total) || datos.limite_total < 0) {
          throw new Error('El límite total debe ser un número mayor o igual a 0')
        }
        await actualizar.mutateAsync({ tarjetaId: original.id, payload: datos })
      } else {
        await crear.mutateAsync(datos)
      }
      router.back()
      avisar('Tarjeta guardada')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      'Eliminar tarjeta',
      `¿Eliminar ${original.nombre}? También se borran sus compras en cuotas, con las cuotas ya cargadas en cada mes. No se puede deshacer.`,
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.dismissTo('/tarjetas')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear tarjeta'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
      <CampoTexto
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Visa Galicia"
      />
      <CampoMonto etiqueta="Límite total" value={limite} onChangeText={setLimite} placeholder="0" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <CampoTexto
            etiqueta="Día de cierre"
            value={cierre}
            onChangeText={setCierre}
            keyboardType="number-pad"
            placeholder="25"
          />
        </View>
        <View style={{ flex: 1 }}>
          <CampoTexto
            etiqueta="Día de vencimiento"
            value={vencimiento}
            onChangeText={setVencimiento}
            keyboardType="number-pad"
            placeholder="5"
          />
        </View>
      </View>
      {original && (
        <Boton
          titulo="Eliminar tarjeta"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
