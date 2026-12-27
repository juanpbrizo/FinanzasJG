import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { detalleMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import {
  useActualizarCuotaIndividual,
  useCompraCuota,
  useCuotasDetalle,
  useEliminarCompraCuotas,
  useEstadoCompraCuotas,
  useMovimientosCompraCuotas,
  useRecalcularCuotasPendientes,
} from '@finanzasjg/core/tarjetas/hooks'
import { CampoTexto, MensajeError, montoParaEditar } from '../../componentes/Formulario'
import { Boton, Cargando, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { leerMonto } from '../../lib/monto'
import { useColores } from '../../lib/tema'

/** Una compra: corregirla, borrarla, ajustar una cuota o recalcular lo que falta. */
export default function PantallaCompra() {
  const c = useColores()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: compra, isLoading } = useCompraCuota(id)
  const { data: estado } = useEstadoCompraCuotas(id)
  const { data: detalle } = useCuotasDetalle(id)
  const { data: movimientos } = useMovimientosCompraCuotas(id)
  const eliminar = useEliminarCompraCuotas()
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

  // Solo las cuotas de meses ya abiertos tienen un gasto cargado que se pueda ajustar.
  const cuotas = (detalle ?? []).map((q) => ({
    ...q,
    movimiento: movimientos?.find((m) => m.numero_cuota === q.numero_cuota),
  }))
  const pagado = Number(estado?.total_pagado_acumulado ?? 0)
  const falta = Number(estado?.saldo_pendiente ?? 0)
  const totalVigente = estado ? pagado + falta : Number(compra.monto_total)
  const cambioTotal = Math.abs(totalVigente - Number(compra.monto_total)) >= 0.01

  const borrar = async () => {
    setError(null)
    const ok = await confirmar(
      'Borrar compra',
      `¿Borrar "${compra.descripcion}" con todas sus cuotas? También se quitan de los gastos de cada mes. No se puede deshacer.`,
      'Borrar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(compra.id)
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const elegir = (cuotaId: string, monto: number) => {
    setError(null)
    setCuotaElegida(cuotaElegida === cuotaId ? null : cuotaId)
    setNuevoMonto(montoParaEditar(monto))
  }

  const guardarCuota = async () => {
    if (!cuotaElegida) return
    setError(null)
    const valor = leerMonto(nuevoMonto)
    if (!Number.isFinite(valor) || valor <= 0) return setError('El monto tiene que ser mayor a 0.')
    try {
      await ajustar.mutateAsync({ movimientoId: cuotaElegida, nuevoMonto: valor })
      setCuotaElegida(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const guardarSaldo = async () => {
    setError(null)
    const valor = leerMonto(nuevoSaldo)
    if (!Number.isFinite(valor) || valor <= 0) return setError('El saldo tiene que ser mayor a 0.')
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
          <Texto style={{ fontWeight: '600' }}>{formatCurrency(totalVigente)}</Texto>
        </View>
        {detalleMoneda(compra) && (
          <Texto variante="chico" tenue>
            Compra de {detalleMoneda(compra)}
          </Texto>
        )}
        {cambioTotal && (
          <Texto variante="chico" tenue>
            La cargaste por {formatCurrency(compra.monto_total)} y después cambiaste las cuotas o el
            saldo.
          </Texto>
        )}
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
            <Texto variante="chico" tenue>
              Una cuota cuenta como pagada cuando marcás como pagado el resumen de la tarjeta, o
              cuando termina su mes.
            </Texto>
          </>
        )}
      </Tarjeta>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Editar"
            icono="create-outline"
            secundario
            onPress={() => router.push({ pathname: '/compra/nueva', params: { id: compra.id } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo={eliminar.isPending ? 'Borrando…' : 'Borrar'}
            icono="trash-outline"
            variante="peligro"
            desactivado={eliminar.isPending}
            onPress={borrar}
          />
        </View>
      </View>
      <MensajeError>{error}</MensajeError>

      <Tarjeta>
        <Texto variante="subtitulo">Cuotas</Texto>
        <Texto variante="chico" tenue>
          Tocá una cuota para cambiar su monto (por ejemplo, si llegó distinto en el resumen). Las
          de meses que todavía no abriste se ven en gris y se ajustan cuando llegue su mes.
        </Texto>
        {cuotas.map((q) => (
          <View key={q.numero_cuota} style={{ gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              disabled={!q.movimiento}
              onPress={() => q.movimiento && elegir(q.movimiento.id, Number(q.monto))}
              style={({ pressed }) => ({
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 12,
                paddingVertical: 6,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Texto style={{ flex: 1 }} tenue={!q.movimiento}>
                {q.numero_cuota}/{compra.cantidad_cuotas} · {formatMonthLabel(q.periodo ?? '')}
                {q.pagada ? ' · pagada' : ''}
              </Texto>
              <Texto
                tenue={!q.movimiento}
                style={{ fontWeight: q.movimiento?.ajustado_manualmente ? '700' : '400' }}
              >
                {formatCurrency(q.monto)}
                {q.movimiento?.ajustado_manualmente ? ' *' : ''}
              </Texto>
            </Pressable>
            {q.movimiento && cuotaElegida === q.movimiento.id && (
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
        {cuotas.some((q) => q.movimiento?.ajustado_manualmente) && (
          <Texto variante="chico" tenue>
            * ajustada a mano
          </Texto>
        )}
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
    </ScrollView>
  )
}
