import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import type { Frasco } from '@finanzasjg/core/frascos/calcular'
import {
  useActualizarFrasco,
  useCrearFrasco,
  useEliminarFrasco,
  useFrascos,
} from '@finanzasjg/core/frascos/hooks'
import type { Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../../componentes/Aviso'
import { CampoMes } from '../../componentes/CampoFecha'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../../componentes/Formulario'
import { Segmentado } from '../../componentes/Segmentado'
import { Boton, Cargando, Interruptor, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { leerMonto, montoParaEditar } from '../../lib/monto'

export default function PantallaEditarFrasco() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: frascos, isLoading } = useFrascos()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = id ? frascos?.find((f) => f.id === id) : undefined
  return (
    <>
      <Stack.Screen options={{ title: original ? 'Editar frasco' : 'Nuevo frasco' }} />
      <FormularioFrasco original={original} />
    </>
  )
}

function FormularioFrasco({ original }: { original?: Frasco }) {
  const crear = useCrearFrasco()
  const actualizar = useActualizarFrasco()
  const eliminar = useEliminarFrasco()
  const avisar = useAviso()
  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [moneda, setMoneda] = useState<Moneda>(original?.moneda ?? 'ARS')
  const [tope, setTope] = useState(montoParaEditar(original?.tope))
  const [mes, setMes] = useState(original?.fecha?.slice(0, 7) ?? '')
  const [inicial, setInicial] = useState('')
  const [automatico, setAutomatico] = useState(Boolean(original?.aporteAutomatico))
  const [aporte, setAporte] = useState(montoParaEditar(original?.aporteAutomatico))
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    const datos = {
      nombre,
      tope: tope.trim() ? leerMonto(tope) : null,
      fecha: mes ? `${mes}-01` : null,
      aporteAutomatico: automatico ? leerMonto(aporte) : null,
    }
    try {
      if (original) await actualizar.mutateAsync({ id: original.id, datos })
      else
        await crear.mutateAsync({
          ...datos,
          moneda,
          saldoInicial: inicial.trim() ? leerMonto(inicial) : 0,
        })
      router.back()
      avisar(original ? 'Cambios guardados' : 'Frasco creado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      'Eliminar frasco',
      `¿Eliminar "${original.nombre}"? Los meses en los que guardaste plata no cambian.`,
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.dismissTo({ pathname: '/cuentas', params: { seccion: 'ahorro' } })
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
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear frasco'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
      <MontoPrincipal
        etiqueta="¿Hasta cuánto querés juntar?"
        value={tope}
        onChangeText={setTope}
        placeholder="0"
        accion={
          <Segmentado
            compacto
            etiquetaAccesible="Moneda"
            opciones={[
              { valor: 'ARS', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
            valor={moneda}
            onCambio={setMoneda}
            desactivado={!!original}
          />
        }
      />
      <CampoTexto
        etiqueta="¿Para qué es?"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Mudanza, teléfono…"
      />
      <CampoMes etiqueta="¿Para cuándo?" value={mes} onChange={setMes} />
      <Interruptor
        titulo="Guardar solo todos los meses"
        detalle="Se hace al armar el mes. Si no alcanza, queda pendiente y te avisa."
        valor={automatico}
        onCambio={setAutomatico}
      />
      {automatico && (
        <CampoMonto
          etiqueta={`Monto por mes${moneda === 'USD' ? ' (USD)' : ''}`}
          value={aporte}
          onChangeText={setAporte}
          placeholder="0,00"
        />
      )}
      {!original && (
        <>
          <CampoMonto
            etiqueta="Plata que ya tenías ahorrada (opcional)"
            value={inicial}
            onChangeText={setInicial}
            placeholder="0,00"
          />
          <Texto variante="chico" tenue>
            No se descuenta de lo disponible del mes.
          </Texto>
        </>
      )}
      {original && (
        <Boton
          titulo="Eliminar frasco"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
