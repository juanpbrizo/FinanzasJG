import { useState } from 'react'
import { View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useFondosPorConvertir } from '@finanzasjg/core/frascos/hooks'
import type { FondoInversionPorConvertir } from '@finanzasjg/core/inversiones/api'
import type { Capitalizacion } from '@finanzasjg/core/inversiones/calcular'
import {
  useConvertirFondosInversion,
  useFondosInversionPorConvertir,
  useSimularConversionInversion,
} from '@finanzasjg/core/inversiones/hooks'
import { useAviso } from '../componentes/Aviso'
import { AvisoConvertir } from '../componentes/AvisosAhorro'
import { CampoCapitalizacion } from '../componentes/ControlesProyeccion'
import { CampoMonto, Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Cargando, Separador, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto, montoParaEditar } from '../lib/monto'

/** Pasa los fondos de inversión a la sección nueva, confirmando cada saldo. */
export default function PantallaConvertirInversiones() {
  const { session } = useAuth()
  const { data: fondos, isLoading } = useFondosInversionPorConvertir()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (!fondos?.length) {
    return (
      <Formulario>
        <Texto tenue>No quedan fondos de inversión para pasar.</Texto>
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

function FormularioConversion({ fondos }: { fondos: FondoInversionPorConvertir[] }) {
  const { data: deAhorro } = useFondosPorConvertir()
  const simular = useSimularConversionInversion()
  const convertir = useConvertirFondosInversion()
  const avisar = useAviso()
  const [valores, setValores] = useState(() =>
    Object.fromEntries(
      fondos.map((f) => [
        f.plantilla_id,
        {
          saldo: montoParaEditar(f.saldo),
          tna: '',
          capitalizacion: 6 as Capitalizacion,
          aporte: montoParaEditar(f.aporte),
        },
      ]),
    ),
  )
  const cambiar = (id: string, cambio: Partial<(typeof valores)[string]>) => {
    setValores((v) => ({ ...v, [id]: { ...v[id], ...cambio } }))
    simular.reset()
    convertir.reset()
  }

  const elegidos = fondos.map((f) => {
    const v = valores[f.plantilla_id]
    return {
      plantilla_id: f.plantilla_id,
      saldo: leerMonto(v.saldo) || 0,
      tna: v.tna.trim() ? leerMonto(v.tna) : null,
      capitalizacion: v.capitalizacion,
      aporte: leerMonto(v.aporte) || null,
    }
  })
  const conCargos = fondos.filter((f) => f.cargos.length > 0)
  const faltaAhorro = !!deAhorro?.length
  const vista = simular.data
  const error = simular.error ?? convertir.error

  const guardar = async () => {
    try {
      await convertir.mutateAsync(elegidos)
      router.dismissTo({ pathname: '/cuentas', params: { seccion: 'inversiones' } })
      avisar('Listo, tus fondos ya son inversiones')
    } catch {
      // Se muestra arriba del botón.
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error?.message}</MensajeError>
          {vista ? (
            <Boton
              titulo={convertir.isPending ? 'Guardando…' : 'Convertir a inversiones'}
              desactivado={convertir.isPending}
              onPress={() => void guardar()}
            />
          ) : (
            <Boton
              titulo={simular.isPending ? 'Calculando…' : 'Ver cómo queda'}
              desactivado={simular.isPending || conCargos.length > 0 || faltaAhorro}
              onPress={() => simular.mutate(elegidos)}
            />
          )}
        </>
      }
    >
      <Texto tenue>
        Revisá cuánto hay en cada uno y poné la TNA que esperás. No se borra nada: los meses
        anteriores quedan como están.
      </Texto>
      {faltaAhorro && (
        <>
          <Texto>Primero van los de ahorro, para que cada saldo quede en su lugar.</Texto>
          <AvisoConvertir />
        </>
      )}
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
          <Renglon
            titulo="Sin asignar"
            valor={`${formatCurrency(vista.sin_asignar_antes)} → ${formatCurrency(vista.sin_asignar_despues)}`}
          />
          <Separador />
          {vista.fondos.map((f) => (
            <Renglon
              key={f.plantilla_id}
              titulo={`Inversión ${f.nombre}`}
              valor={formatCurrency(f.saldo)}
            />
          ))}
          <Texto variante="chico" tenue>
            Lo disponible baja porque lo invertido deja de contarse ahí.
          </Texto>
        </Tarjeta>
      )}
      {fondos.map((f) => {
        const id = f.plantilla_id
        const v = valores[id]
        return (
          <Tarjeta key={id} style={{ gap: 14 }}>
            <Texto variante="subtitulo">{f.nombre}</Texto>
            <CampoMonto
              etiqueta="Invertido hoy"
              value={v.saldo}
              onChangeText={(saldo) => cambiar(id, { saldo })}
              placeholder="0"
            />
            <CampoMonto
              etiqueta="TNA estimada (%)"
              value={v.tna}
              onChangeText={(tna) => cambiar(id, { tna })}
              placeholder="0"
            />
            <CampoCapitalizacion
              valor={v.capitalizacion}
              onCambio={(capitalizacion) => cambiar(id, { capitalizacion })}
            />
            <CampoMonto
              etiqueta="Se invierte solo por mes"
              value={v.aporte}
              onChangeText={(aporte) => cambiar(id, { aporte })}
              placeholder="A mano"
            />
          </Tarjeta>
        )
      })}
    </Formulario>
  )
}
