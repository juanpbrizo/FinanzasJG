import { useState } from 'react'
import { Switch, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { TIPOS_CUENTA, type TipoCuenta } from '@finanzasjg/core/cuentas/conciliar'
import type { SaldoCuenta } from '@finanzasjg/core/cuentas/api'
import {
  useActualizarCuenta,
  useCrearCuenta,
  useEliminarCuenta,
  useSaldosCuentas,
} from '@finanzasjg/core/cuentas/hooks'
import { Chips } from '../../componentes/Chips'
import { CampoMonto, CampoTexto, Formulario, MensajeError } from '../../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { leerMonto, montoParaEditar } from '../../lib/monto'

export default function PantallaEditarCuenta() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: cuentas, isLoading } = useSaldosCuentas()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = id ? cuentas?.find((c) => c.id === id) : undefined
  return (
    <>
      <Stack.Screen options={{ title: original ? 'Editar cuenta' : 'Nueva cuenta' }} />
      <FormularioCuenta original={original} />
    </>
  )
}

function FormularioCuenta({ original }: { original?: SaldoCuenta }) {
  const crear = useCrearCuenta()
  const actualizar = useActualizarCuenta()
  const eliminar = useEliminarCuenta()
  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [tipo, setTipo] = useState<TipoCuenta>(original?.tipo ?? 'banco')
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>(original?.moneda ?? 'ARS')
  const [saldo, setSaldo] = useState(montoParaEditar(original?.saldo_inicial))
  const [fecha, setFecha] = useState(original?.fecha_saldo_inicial ?? hoyLocal())
  const [activa, setActiva] = useState(original?.activa ?? true)
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    const saldoInicial = saldo.trim() ? leerMonto(saldo) : 0
    if (!Number.isFinite(saldoInicial)) return setError('El saldo tiene que ser un número.')
    const comun = { nombre, tipo, saldo_inicial: saldoInicial, fecha_saldo_inicial: fecha }
    try {
      if (original) {
        await actualizar.mutateAsync({ id: original.id, cambios: { ...comun, activa } })
      } else {
        await crear.mutateAsync({ ...comun, moneda })
      }
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      'Eliminar cuenta',
      `¿Eliminar "${original.nombre}"? Los gastos e ingresos quedan sin cuenta.`,
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.dismissTo('/cuentas')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      <CampoTexto
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Mercado Pago, Galicia, Billetera…"
      />
      <Campo etiqueta="Tipo">
        <Chips
          etiquetaAccesible="Tipo de cuenta"
          opciones={TIPOS_CUENTA}
          valor={tipo}
          onCambio={(v) => setTipo(v as TipoCuenta)}
        />
      </Campo>
      {!original && (
        <Campo etiqueta="Moneda">
          <Chips
            etiquetaAccesible="Moneda"
            opciones={[
              { valor: 'ARS', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
            valor={moneda}
            onCambio={(v) => setMoneda(v as 'ARS' | 'USD')}
          />
        </Campo>
      )}
      <CampoMonto
        etiqueta="Saldo inicial"
        value={saldo}
        onChangeText={setSaldo}
        keyboardType="numbers-and-punctuation"
        placeholder="0,00"
      />
      <CampoTexto
        etiqueta="A la fecha (AAAA-MM-DD)"
        value={fecha}
        onChangeText={setFecha}
        keyboardType="numbers-and-punctuation"
      />
      <Texto variante="chico" tenue>
        El saldo se calcula desde esa fecha sumando ingresos y restando los gastos con esta cuenta.
        Los gastos con tarjeta de crédito no la tocan hasta que pagás el resumen.
      </Texto>
      {original && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Texto style={{ flex: 1 }}>Activa</Texto>
          <Switch accessibilityLabel="Activa" value={activa} onValueChange={setActiva} />
        </View>
      )}
      <MensajeError>{error}</MensajeError>
      <Boton titulo={ocupado ? 'Guardando…' : 'Guardar'} desactivado={ocupado} onPress={guardar} />
      {original && (
        <Boton titulo="Eliminar cuenta" secundario desactivado={ocupado} onPress={borrar} />
      )}
    </Formulario>
  )
}
