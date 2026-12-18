import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import {
  useActualizarCuotaIndividual,
  useCompraCuota,
  useEstadoCompraCuotas,
  useMovimientosCompraCuotas,
  useRecalcularCuotasPendientes,
} from '@finanzasjg/core/tarjetas/hooks'
import { CampoTexto, MensajeError, montoParaEditar } from '../../componentes/Formulario'
import { Boton, Cargando, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { leerMonto } from '../../lib/monto'
import { useColores } from '../../lib/tema'

/** Cuotas de una compra: ajustar una cuota o recalcular el saldo que falta. */
export default function PantallaCompra() {
  const c = useColores()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: compra, isLoading } = useCompraCuota(id)
  const { data: estado } = useEstadoCompraCuotas(id)
  const { data: cuotas } = useMovimientosCompraCuotas(id)
  const ajustar = useActualizarCuotaIndividual()
  const recalcular = useRecalcularCuotasPendientes()

  const [cuotaElegida, setCuotaElegida] = useState<string | null>(null)
  const [nuevoMonto, setNuevoMonto] = useState('')
  const [nuevoSaldo, setNuevoSaldo] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (!compra)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró la compra.
      </Texto>
    )

  const elegir = (cuotaId: string, monto: number) => {
    setError(null)
    setCuotaElegida(cuotaElegida === cuotaId ? null : cuotaId)
    setNuevoMonto(montoParaEditar(monto))
  }

  const guardarCuota = async () => {
    if (!cuotaElegida) return
    const valor = leerMonto(nuevoMonto)
    if (!Number.isFinite(valor) || valor < 0) return setError('El monto no puede ser negativo.')
    try {
      await ajustar.mutateAsync({ movimientoId: cuotaElegida, nuevoMonto: valor })
      setCuotaElegida(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const guardarSaldo = async () => {
    const valor = leerMonto(nuevoSaldo)
    if (!Number.isFinite(valor) || valor < 0) return setError('El saldo no puede ser negativo.')
    try {
      await recalcular.mutateAsync({ compraId: compra.id, nuevoSaldo: valor })
      setNuevoSaldo('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: compra.descripcion }} />
      <Tarjeta>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto tenue>Total</Texto>
          <Texto style={{ fontWeight: '600' }}>{formatCurrency(compra.monto_total)}</Texto>
        </View>
        {estado && (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texto tenue>Pagado</Texto>
              <Texto>{formatCurrency(estado.total_pagado_acumulado)}</Texto>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texto tenue>Falta</Texto>
              <Texto style={{ fontWeight: '600' }}>{formatCurrency(estado.saldo_pendiente)}</Texto>
            </View>
          </>
        )}
      </Tarjeta>

      <Tarjeta>
        <Texto variante="subtitulo">Cuotas</Texto>
        <Texto variante="chico" tenue>
          Tocá una cuota para cambiar su monto (por ejemplo, si llegó distinto en el resumen).
        </Texto>
        {(cuotas ?? []).map((q) => (
          <View key={q.id} style={{ gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => elegir(q.id, Number(q.monto))}
              style={({ pressed }) => ({
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 6,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Texto>
                {q.numero_cuota}/{q.total_cuotas} · {formatMonthLabel(q.fecha_transaccion)}
              </Texto>
              <Texto style={{ fontWeight: q.ajustado_manualmente ? '700' : '400' }}>
                {formatCurrency(q.monto)}
                {q.ajustado_manualmente ? ' *' : ''}
              </Texto>
            </Pressable>
            {cuotaElegida === q.id && (
              <View style={{ gap: 8 }}>
                <CampoTexto
                  etiqueta={`Nuevo monto de la cuota ${q.numero_cuota}`}
                  value={nuevoMonto}
                  onChangeText={setNuevoMonto}
                  keyboardType="decimal-pad"
                  autoFocus
                />
                <Boton
                  titulo={ajustar.isPending ? 'Guardando…' : 'Guardar cuota'}
                  desactivado={ajustar.isPending}
                  onPress={guardarCuota}
                />
              </View>
            )}
          </View>
        ))}
        <Texto variante="chico" tenue>
          * ajustada a mano
        </Texto>
      </Tarjeta>

      <Tarjeta>
        <Texto variante="subtitulo">Recalcular lo que falta</Texto>
        <Texto variante="chico" tenue>
          Si el saldo pendiente cambió (por ejemplo, por una refinanciación), se reparte en las
          cuotas que quedan.
        </Texto>
        <CampoTexto
          etiqueta="Nuevo saldo pendiente"
          value={nuevoSaldo}
          onChangeText={setNuevoSaldo}
          keyboardType="decimal-pad"
          placeholder={estado ? montoParaEditar(estado.saldo_pendiente) : '0'}
        />
        <Boton
          titulo={recalcular.isPending ? 'Recalculando…' : 'Recalcular'}
          secundario
          desactivado={recalcular.isPending || !nuevoSaldo}
          onPress={guardarSaldo}
        />
      </Tarjeta>
      <MensajeError>{error}</MensajeError>
    </ScrollView>
  )
}
