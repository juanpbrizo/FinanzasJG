import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import {
  useActualizarFondoPlantilla,
  useCrearFondoPlantilla,
  useEliminarFondoPlantilla,
  useFondosPlantilla,
} from '@finanzasjg/core/presupuesto/hooks'
import { AvisoConvertirDeudas } from '../componentes/AvisoConvertirDeudas'
import { Chips } from '../componentes/Chips'
import { CampoMonto, CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { useAviso } from '../componentes/Aviso'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { leerMonto, montoParaEditar } from '../lib/monto'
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
  const avisar = useAviso()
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
      avisar('Fondo guardado')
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
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear fondo'}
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
        placeholder="Casa, Auto…"
      />
      <CampoMonto
        etiqueta="Monto sugerido por mes"
        value={monto}
        onChangeText={setMonto}
        placeholder="0"
      />
      {original && original.tipo !== 'gasto' && (
        <Campo etiqueta="Tipo">
          <Chips
            etiquetaAccesible="Tipo"
            opciones={TIPOS_FONDO.filter((t) => t.valor === 'gasto' || original.tipo === t.valor)}
            valor={tipo}
            onCambio={(v) => setTipo(v as TipoFondo)}
          />
        </Campo>
      )}
      <Texto variante="chico" tenue>
        Para juntar plata creá un frasco en Mi plata › Ahorro. Lo que invertís va en Inversiones y
        lo que debés, en Deudas.
      </Texto>
      {original?.tipo === 'deuda' && <AvisoConvertirDeudas />}
      {original && (
        <Boton
          titulo="Eliminar fondo"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
