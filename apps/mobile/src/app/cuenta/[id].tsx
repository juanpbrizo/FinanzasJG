import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatDate, hoyLocal } from '@finanzasjg/core/formatters'
import { ajusteParaConciliar } from '@finanzasjg/core/cuentas/conciliar'
import {
  useActividadCuenta,
  useRegistrarMovimientoCuenta,
  useSaldosCuentas,
} from '@finanzasjg/core/cuentas/hooks'
import { CampoTexto, MensajeError } from '../../componentes/Formulario'
import { Boton, Cargando, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { enMoneda, nombreTipoCuenta } from '../../lib/cuentas'
import { leerMonto } from '../../lib/monto'
import { useColores } from '../../lib/tema'

/** Detalle de una cuenta: saldo, conciliar y ultimos movimientos. */
export default function PantallaCuenta() {
  const c = useColores()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: cuentas, isLoading } = useSaldosCuentas()
  const cuenta = cuentas?.find((x) => x.id === id)
  const { data: actividad, isLoading: cargandoActividad } = useActividadCuenta(cuenta)
  const registrar = useRegistrarMovimientoCuenta()
  const [real, setReal] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (!cuenta) return <Texto style={{ padding: 16 }}>No se encontró la cuenta.</Texto>

  const conciliar = async () => {
    setError(null)
    setAviso(null)
    const valor = leerMonto(real)
    if (!Number.isFinite(valor)) return setError('Escribí el saldo que ves en el banco.')
    const ajuste = ajusteParaConciliar(cuenta.id, cuenta.saldo, valor, hoyLocal())
    if (!ajuste) return setAviso('El saldo ya coincide.')
    try {
      await registrar.mutateAsync(ajuste)
      setReal('')
      setAviso(
        `Listo: ajuste de ${ajuste.hacia_cuenta_id ? '+' : '−'}${enMoneda(cuenta.moneda, ajuste.monto)}.`,
      )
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
      <Stack.Screen options={{ title: cuenta.nombre }} />
      <Tarjeta>
        <Texto variante="chico" tenue>
          {nombreTipoCuenta(cuenta.tipo)} · saldo
        </Texto>
        <Texto variante="titulo" style={cuenta.saldo < 0 ? { color: c.peligro } : undefined}>
          {enMoneda(cuenta.moneda, cuenta.saldo)}
        </Texto>
      </Tarjeta>
      <Tarjeta>
        <Texto variante="subtitulo">Conciliar</Texto>
        <Texto variante="chico" tenue>
          Escribí lo que ves en el banco o la billetera y se ajusta la diferencia.
        </Texto>
        <CampoTexto
          etiqueta="Saldo real"
          value={real}
          onChangeText={setReal}
          keyboardType="numbers-and-punctuation"
        />
        <MensajeError>{error}</MensajeError>
        {aviso && <Texto tenue>{aviso}</Texto>}
        <Boton
          titulo={registrar.isPending ? 'Guardando…' : 'Conciliar'}
          desactivado={registrar.isPending}
          onPress={conciliar}
        />
      </Tarjeta>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Mover plata"
            secundario
            onPress={() => router.push({ pathname: '/mover-plata', params: { desde: cuenta.id } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Editar"
            secundario
            onPress={() => router.push({ pathname: '/cuenta/editar', params: { id: cuenta.id } })}
          />
        </View>
      </View>
      <Tarjeta>
        <Texto variante="subtitulo">Movimientos</Texto>
        {cargandoActividad ? (
          <Texto tenue>Cargando…</Texto>
        ) : !actividad?.length ? (
          <Texto tenue>Todavía no hay movimientos.</Texto>
        ) : (
          actividad.map((a) => (
            <View
              key={`${a.origen}-${a.id}`}
              style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
            >
              <View style={{ flex: 1 }}>
                <Texto numberOfLines={1}>{a.descripcion}</Texto>
                <Texto variante="chico" tenue>
                  {formatDate(a.fecha)}
                </Texto>
              </View>
              <Texto style={a.importe > 0 ? { color: c.okTexto } : undefined}>
                {a.importe > 0 ? '+' : '−'}
                {enMoneda(cuenta.moneda, Math.abs(a.importe))}
              </Texto>
            </View>
          ))
        )}
      </Tarjeta>
    </ScrollView>
  )
}
