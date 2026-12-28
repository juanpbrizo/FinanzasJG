import { useState } from 'react'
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
import { CampoFecha } from '../../componentes/CampoFecha'
import { Chips } from '../../componentes/Chips'
import { CampoMonto, CampoTexto, Formulario, MensajeError } from '../../componentes/Formulario'
import { useAviso } from '../../componentes/Aviso'
import { Boton, Campo, Cargando, Interruptor, Texto } from '../../componentes/ui'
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
  const avisar = useAviso()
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
      avisar('Cuenta guardada')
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
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={ocupado ? 'Guardando…' : 'Guardar'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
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
      <CampoFecha etiqueta="Ese saldo es del día" value={fecha} onChange={setFecha} />
      <Texto variante="chico" tenue>
        El saldo se calcula desde esa fecha sumando ingresos y restando los gastos con esta cuenta.
        Los gastos con tarjeta de crédito no la tocan hasta que pagás el resumen.
      </Texto>
      {original && (
        <Interruptor
          titulo="Activa"
          detalle="Si la apagás, deja de aparecer al cargar gastos."
          valor={activa}
          onCambio={setActiva}
        />
      )}
      {original && (
        <Boton
          titulo="Eliminar cuenta"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
