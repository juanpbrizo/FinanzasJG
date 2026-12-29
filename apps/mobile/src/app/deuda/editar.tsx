import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import type { Deuda } from '@finanzasjg/core/deudas/calcular'
import {
  useCrearDeuda,
  useDeudas,
  useEliminarDeuda,
  useRenombrarDeuda,
} from '@finanzasjg/core/deudas/hooks'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { useAviso } from '../../componentes/Aviso'
import { CamposDeuda, type DebeHoy } from '../../componentes/CamposDeuda'
import { CampoTexto, Formulario, MensajeError } from '../../componentes/Formulario'
import { Boton, Cargando, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { leerMonto } from '../../lib/monto'
import { volver } from '../../lib/volver'

/** Nueva deuda (sola o de un fondo que ya existe) o cambio de nombre. */
export default function PantallaEditarDeuda() {
  const params = useLocalSearchParams<{ id?: string; fondo?: string }>()
  const { session } = useAuth()
  const { data: deudas, isLoading } = useDeudas()
  const { data: plantilla, isLoading: cargandoPlantilla } = useFondosPlantilla()
  if (!session) return <Redirect href="/login" />
  if (isLoading || cargandoPlantilla) return <Cargando />
  const original = params.id ? deudas?.find((d) => d.id === params.id) : undefined
  return (
    <>
      <Stack.Screen options={{ title: original ? 'Editar deuda' : 'Nueva deuda' }} />
      <FormularioDeuda original={original} fondo={plantilla?.find((f) => f.id === params.fondo)} />
    </>
  )
}

function FormularioDeuda({
  original,
  fondo,
}: {
  original?: Deuda
  fondo?: { id: string; nombre: string }
}) {
  const crear = useCrearDeuda()
  const renombrar = useRenombrarDeuda()
  const eliminar = useEliminarDeuda()
  const avisar = useAviso()
  const [nombre, setNombre] = useState(original?.nombre ?? fondo?.nombre ?? '')
  const [debe, setDebe] = useState<DebeHoy>({ moneda: 'ARS', monto: '' })
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || renombrar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    try {
      if (original) await renombrar.mutateAsync({ id: original.id, nombre })
      else
        await crear.mutateAsync({
          nombre,
          moneda: debe.moneda,
          monto: leerMonto(debe.monto),
          fondoPlantillaId: fondo?.id,
        })
      volver()
      avisar(original ? 'Cambios guardados' : 'Deuda cargada')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      'Eliminar deuda',
      `¿Eliminar "${original.nombre}"? Los pagos que ya hiciste quedan en sus meses y no te devuelven plata.`,
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.dismissTo({ pathname: '/cuentas', params: { seccion: 'deudas' } })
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
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Cargar deuda'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
      <CampoTexto
        etiqueta="A quién o qué le debés"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Préstamo del banco"
      />
      {original ? (
        <Boton
          titulo="Eliminar deuda"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      ) : (
        <>
          <CamposDeuda valor={debe} onCambio={setDebe} />
          <Texto variante="chico" tenue>
            Cargarla no descuenta plata del mes: solo la descuentan los pagos. Las cuotas de tus
            tarjetas no van acá, porque se contarían dos veces.
          </Texto>
        </>
      )}
    </Formulario>
  )
}
