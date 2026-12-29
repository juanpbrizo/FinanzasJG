import { useState } from 'react'
import { View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { formatEnMoneda, type Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { historialMontos, type Servicio } from '@finanzasjg/core/servicios/calcular'
import {
  useCambiarMontoServicio,
  useCancelarCambioServicio,
  useServicios,
} from '@finanzasjg/core/servicios/hooks'
import { useAviso } from '../componentes/Aviso'
import { Formulario, MensajeError } from '../componentes/Formulario'
import { MontoServicio, SelectorDesde } from '../componentes/MontoServicio'
import { Boton, Cargando, Monto, Seccion, Separador, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

/** Cambiar el monto de un servicio desde un mes, y ver cómo fue cambiando. */
export default function PantallaMontoServicio() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: servicios, isLoading } = useServicios()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const servicio = servicios?.find((s) => s.id === id)
  if (!servicio)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró el servicio.
      </Texto>
    )
  return (
    <>
      <Stack.Screen options={{ title: `Monto de ${servicio.nombre}` }} />
      <FormularioMonto servicio={servicio} />
    </>
  )
}

function FormularioMonto({ servicio }: { servicio: Servicio }) {
  const cambiar = useCambiarMontoServicio()
  const cancelar = useCancelarCambioServicio()
  const avisar = useAviso()
  const historial = historialMontos(servicio)
  const actual = periodoActual()
  const [monto, setMonto] = useState('')
  const [moneda, setMoneda] = useState<Moneda>(historial[0]?.moneda ?? 'ARS')
  const [desde, setDesde] = useState(actual)
  const [error, setError] = useState<string | null>(null)
  const ocupado = cambiar.isPending || cancelar.isPending

  const guardar = async () => {
    setError(null)
    try {
      await cambiar.mutateAsync({
        id: servicio.id,
        datos: { monto: leerMonto(monto), moneda, desde },
      })
      router.back()
      avisar(`Nuevo monto desde ${formatMonthLabel(desde)}`)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const cancelarCambio = async (mes: string) => {
    setError(null)
    try {
      await cancelar.mutateAsync({ id: servicio.id, desde: mes })
      avisar('Cambio cancelado')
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
            titulo={ocupado ? 'Guardando…' : 'Cambiar monto'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
      <MontoServicio monto={monto} setMonto={setMonto} moneda={moneda} setMoneda={setMoneda} />
      <SelectorDesde
        desde={desde}
        onCambio={setDesde}
        ayuda="Los meses anteriores no cambian. Un cobro que corregiste a mano tampoco."
      />
      <View style={{ gap: 10 }}>
        <Seccion titulo="Historial" />
        <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
          {historial.map((m, i) => {
            const programado = m.desde > actual
            return (
              <View key={m.desde}>
                {i > 0 && <Separador />}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    minHeight: 56,
                    paddingVertical: 8,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Texto style={{ fontWeight: '700' }}>Desde {formatMonthLabel(m.desde)}</Texto>
                    {(programado || m.variacion !== null) && (
                      <Texto variante="chico" tenue>
                        {[
                          programado && 'Programado',
                          m.variacion !== null &&
                            `${m.variacion > 0 ? '+' : ''}${Math.round(m.variacion)} %`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Texto>
                    )}
                  </View>
                  <Monto texto={formatEnMoneda(m.moneda, m.monto)} tamano={15} />
                </View>
                {programado && i < historial.length - 1 && (
                  <View style={{ paddingBottom: 12 }}>
                    <Boton
                      titulo="Cancelar este cambio"
                      compacto
                      secundario
                      desactivado={ocupado}
                      onPress={() => cancelarCambio(m.desde)}
                    />
                  </View>
                )}
              </View>
            )
          })}
        </Tarjeta>
      </View>
    </Formulario>
  )
}
