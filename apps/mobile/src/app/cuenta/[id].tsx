import { useState } from 'react'
import { ScrollView, View, useColorScheme } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { ajusteParaConciliar } from '@finanzasjg/core/cuentas/conciliar'
import {
  useActividadCuenta,
  useRegistrarMovimientoCuenta,
  useSaldosCuentas,
} from '@finanzasjg/core/cuentas/hooks'
import { CampoMonto, MensajeError } from '../../componentes/Formulario'
import {
  Boton,
  Cargando,
  FilaAccion,
  FilaLista,
  Monto,
  Seccion,
  Separador,
  Tarjeta,
  TarjetaDestacada,
  Texto,
} from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { enMoneda, nombreTipoCuenta } from '../../lib/cuentas'
import { fechaCercana } from '../../lib/fechas'
import { identidadIngreso } from '../../lib/identidad'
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
  const [ajustando, setAjustando] = useState(false)
  const oscuro = useColorScheme() === 'dark'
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
      setAjustando(false)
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
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: cuenta.nombre }} />
      <TarjetaDestacada>
        <View style={{ gap: 4 }}>
          <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
            {nombreTipoCuenta(cuenta.tipo)} · saldo
          </Texto>
          <Monto
            texto={enMoneda(cuenta.moneda, cuenta.saldo)}
            tamano={34}
            color={c.sobreDestacado}
            colorDecimales={c.sobreDestacadoSuave}
          />
        </View>
      </TarjetaDestacada>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Transferir"
            icono="swap-horizontal"
            compacto
            onPress={() => router.push({ pathname: '/mover-plata', params: { desde: cuenta.id } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Editar"
            icono="create-outline"
            secundario
            compacto
            onPress={() => router.push({ pathname: '/cuenta/editar', params: { id: cuenta.id } })}
          />
        </View>
      </View>
      <Tarjeta style={{ paddingVertical: 4 }}>
        <FilaAccion
          icono="checkmark-done-outline"
          titulo="¿No coincide con el banco?"
          detalle="Ajustá el saldo al que ves ahí"
          abierta={ajustando}
          onPress={() => {
            setError(null)
            setAviso(null)
            setAjustando((a) => !a)
          }}
        />
        {ajustando && (
          <View style={{ gap: 12, paddingBottom: 12 }}>
            <CampoMonto
              etiqueta="Saldo real"
              value={real}
              onChangeText={setReal}
              keyboardType="numbers-and-punctuation"
              autoFocus
            />
            <MensajeError>{error}</MensajeError>
            <Boton
              titulo={registrar.isPending ? 'Guardando…' : 'Ajustar saldo'}
              desactivado={registrar.isPending}
              onPress={conciliar}
            />
          </View>
        )}
        {aviso && (
          <Texto variante="chico" tenue style={{ paddingBottom: 12 }}>
            {aviso}
          </Texto>
        )}
      </Tarjeta>
      <Seccion titulo="Movimientos" />
      <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
        {cargandoActividad ? (
          <Cargando />
        ) : !actividad?.length ? (
          <Texto tenue style={{ paddingVertical: 16, textAlign: 'center' }}>
            Todavía no hay movimientos.
          </Texto>
        ) : (
          actividad.map((a, i) => (
            <View key={`${a.origen}-${a.id}`}>
              {i > 0 && <Separador />}
              <FilaLista
                identidad={
                  a.importe > 0
                    ? identidadIngreso(oscuro)
                    : { icono: 'arrow-up-outline', color: c.textoSuave, fondo: c.suave }
                }
                titulo={a.descripcion}
                detalle={fechaCercana(a.fecha)}
                monto={`${a.importe > 0 ? '+' : '−'} ${enMoneda(cuenta.moneda, Math.abs(a.importe))}`}
                colorMonto={a.importe > 0 ? c.okTexto : undefined}
              />
            </View>
          ))
        )}
      </Tarjeta>
    </ScrollView>
  )
}
