import { useState } from 'react'
import { View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import type { FondoPorConvertir } from '@finanzasjg/core/frascos/api'
import {
  useConvertirFondos,
  useFondosPorConvertir,
  useSimularConversion,
} from '@finanzasjg/core/frascos/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { useAviso } from '../componentes/Aviso'
import { CampoMonto, Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Cargando, Separador, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto, montoParaEditar } from '../lib/monto'

/** Pasa los fondos de ahorro a frascos, confirmando cada saldo. */
export default function PantallaConvertirAhorro() {
  const { session } = useAuth()
  const { data: fondos, isLoading } = useFondosPorConvertir()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (!fondos?.length) {
    return (
      <Formulario>
        <Texto tenue>No quedan fondos de ahorro para pasar a frascos.</Texto>
      </Formulario>
    )
  }
  return (
    <FormularioConversion
      key={fondos.map((f) => `${f.plantilla_id}:${f.saldo}`).join()}
      fondos={fondos}
    />
  )
}

function Renglon({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Texto variante="chico" tenue>
        {titulo}
      </Texto>
      <Texto style={{ fontWeight: '700' }}>{valor}</Texto>
    </View>
  )
}

function FormularioConversion({ fondos }: { fondos: FondoPorConvertir[] }) {
  const simular = useSimularConversion()
  const sinFondos = useSinFondos()
  const convertir = useConvertirFondos()
  const avisar = useAviso()
  const [valores, setValores] = useState(() =>
    Object.fromEntries(
      fondos.map((f) => [
        f.plantilla_id,
        {
          saldo: montoParaEditar(f.saldo),
          tope: montoParaEditar(f.tope),
          aporte: montoParaEditar(f.aporte),
        },
      ]),
    ),
  )
  const cambiar = (id: string, campo: 'saldo' | 'tope' | 'aporte') => (texto: string) => {
    setValores((v) => ({ ...v, [id]: { ...v[id], [campo]: texto } }))
    simular.reset()
    convertir.reset()
  }

  const elegidos = fondos.map((f) => {
    const v = valores[f.plantilla_id]
    return {
      plantilla_id: f.plantilla_id,
      fecha: f.fecha,
      saldo: leerMonto(v.saldo) || 0,
      tope: leerMonto(v.tope) || null,
      aporte: leerMonto(v.aporte) || null,
    }
  })
  const conCargos = fondos.filter((f) => f.cargos.length > 0)
  const vista = simular.data
  const error = simular.error ?? convertir.error

  const guardar = async () => {
    try {
      await convertir.mutateAsync(elegidos)
      router.dismissTo({ pathname: '/cuentas', params: { seccion: 'ahorro' } })
      avisar('Listo, tus fondos ya son frascos')
    } catch {
      // Se muestra arriba del botón.
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error ? (error as Error).message : null}</MensajeError>
          {vista ? (
            <Boton
              titulo={convertir.isPending ? 'Guardando…' : 'Convertir a frascos'}
              desactivado={convertir.isPending}
              onPress={() => void guardar()}
            />
          ) : (
            <Boton
              titulo={simular.isPending ? 'Calculando…' : 'Ver cómo queda'}
              desactivado={simular.isPending || conCargos.length > 0}
              onPress={() => simular.mutate(elegidos)}
            />
          )}
        </>
      }
    >
      <Texto tenue>
        Revisá cuánto hay en cada uno y corregilo si no coincide. No se borra nada: los meses
        anteriores quedan como están.
      </Texto>
      {conCargos.map((f) => (
        <MensajeError key={f.plantilla_id}>
          {`${f.cargos.join(', ')} se cobra de ${f.nombre}. Cambiale la categoría antes de convertir.`}
        </MensajeError>
      ))}
      {vista && (
        <Tarjeta>
          <Texto variante="subtitulo">
            Así queda{vista.periodo ? ` ${formatMonthLabel(vista.periodo)}` : ''}
          </Texto>
          <Renglon
            titulo="Dinero disponible"
            valor={`${formatCurrency(vista.disponible_antes)} → ${formatCurrency(vista.disponible_despues)}`}
          />
          {!sinFondos && (
            <Renglon
              titulo="Sin asignar"
              valor={`${formatCurrency(vista.sin_asignar_antes)} → ${formatCurrency(vista.sin_asignar_despues)}`}
            />
          )}
          <Separador />
          {vista.fondos.map((f) => (
            <Renglon
              key={f.plantilla_id}
              titulo={`Frasco ${f.nombre}`}
              valor={formatCurrency(f.saldo)}
            />
          ))}
          <Texto variante="chico" tenue>
            Lo disponible baja porque lo que está en un frasco deja de contarse ahí.
          </Texto>
        </Tarjeta>
      )}
      {fondos.map((f) => {
        const v = valores[f.plantilla_id]
        return (
          <Tarjeta key={f.plantilla_id} style={{ gap: 14 }}>
            <Texto variante="subtitulo">{f.nombre}</Texto>
            <CampoMonto
              etiqueta="Ahorrado hoy"
              value={v.saldo}
              onChangeText={cambiar(f.plantilla_id, 'saldo')}
              placeholder="0"
            />
            <CampoMonto
              etiqueta="Tope"
              value={v.tope}
              onChangeText={cambiar(f.plantilla_id, 'tope')}
              placeholder="Sin tope"
            />
            <CampoMonto
              etiqueta="Se guarda solo por mes"
              value={v.aporte}
              onChangeText={cambiar(f.plantilla_id, 'aporte')}
              placeholder="A mano"
            />
          </Tarjeta>
        )
      })}
    </Formulario>
  )
}
