import { useState } from 'react'
import { View } from 'react-native'
import { Redirect, Stack } from 'expo-router'
import {
  NOMBRE_COTIZACION,
  TIPOS_COTIZACION,
  type Cotizaciones,
  type TipoCotizacion,
} from '@finanzasjg/core/moneda/cotizaciones'
import {
  useActualizarCotizaciones,
  useCotizaciones,
  useGuardarCotizaciones,
} from '@finanzasjg/core/moneda/hooks'
import { CampoTexto, Formulario, MensajeError, montoParaEditar } from '../componentes/Formulario'
import { Boton, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

const fechaHora = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' })

/** F1: cotizaciones del dolar que usan los gastos y suscripciones en dolares. */
export default function PantallaDolar() {
  const { session } = useAuth()
  const { data, isLoading, error, dataUpdatedAt } = useCotizaciones()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  return (
    <>
      <Stack.Screen options={{ title: 'Cotización del dólar' }} />
      {error ? (
        <Texto style={{ padding: 16 }}>{error.message}</Texto>
      ) : (
        <FormularioDolar key={dataUpdatedAt} cotizaciones={data ?? {}} />
      )}
    </>
  )
}

function FormularioDolar({ cotizaciones }: { cotizaciones: Cotizaciones }) {
  const [valores, setValores] = useState<Record<TipoCotizacion, string>>(
    () =>
      Object.fromEntries(
        TIPOS_COTIZACION.map((t) => [t, montoParaEditar(cotizaciones[t]?.valor)]),
      ) as Record<TipoCotizacion, string>,
  )
  const [listo, setListo] = useState(false)
  const guardar = useGuardarCotizaciones()
  const actualizar = useActualizarCotizaciones()
  const error = guardar.error || actualizar.error

  const enviar = () => {
    setListo(false)
    const numeros = Object.fromEntries(
      Object.entries(valores)
        .map(([t, v]) => [t, leerMonto(v)] as const)
        .filter(([, v]) => v > 0),
    )
    guardar.mutate(numeros, { onSuccess: () => setListo(true) })
  }

  return (
    <Formulario>
      <Texto tenue>
        Se usa para pasar a pesos los gastos y las suscripciones en dólares. Se actualiza sola desde
        dolarapi.com (precio de venta). Las suscripciones usan el dólar tarjeta, o el oficial si no
        hay.
      </Texto>
      {TIPOS_COTIZACION.map((tipo) => (
        <View key={tipo} style={{ gap: 2 }}>
          <CampoTexto
            etiqueta={`Dólar ${NOMBRE_COTIZACION[tipo]}`}
            value={valores[tipo]}
            onChangeText={(v) => setValores((prev) => ({ ...prev, [tipo]: v }))}
            keyboardType="decimal-pad"
          />
          {cotizaciones[tipo] && (
            <Texto variante="chico" tenue>
              Actualizado {fechaHora.format(new Date(cotizaciones[tipo].actualizado))}
            </Texto>
          )}
        </View>
      ))}
      <MensajeError>{error ? (error as Error).message : null}</MensajeError>
      {listo && <Texto tenue>Guardado.</Texto>}
      <Boton
        titulo={guardar.isPending ? 'Guardando…' : 'Guardar'}
        desactivado={guardar.isPending}
        onPress={enviar}
      />
      <Boton
        titulo={actualizar.isPending ? 'Consultando…' : 'Traer de internet'}
        secundario
        desactivado={actualizar.isPending}
        onPress={() => actualizar.mutate()}
      />
    </Formulario>
  )
}
