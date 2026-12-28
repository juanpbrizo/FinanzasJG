import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { armarTransferencia, type MovimientoCuentaNuevo } from '@finanzasjg/core/cuentas/conciliar'
import { useRegistrarMovimientoCuenta, useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { CampoFecha } from '../componentes/CampoFecha'
import { Segmentado } from '../componentes/Segmentado'
import { Chips } from '../componentes/Chips'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../componentes/Formulario'
import { useAviso } from '../componentes/Aviso'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

type Tipo = 'transferencia' | 'egreso' | 'ingreso'

const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'transferencia', etiqueta: 'Entre cuentas' },
  { valor: 'egreso', etiqueta: 'Sale plata' },
  { valor: 'ingreso', etiqueta: 'Entra plata' },
]

/** F2: transferencias entre cuentas, compra de dolares, pago del resumen, etc. */
export default function PantallaMoverPlata() {
  const params = useLocalSearchParams<{ desde?: string }>()
  const { session } = useAuth()
  const { data: cuentas, isLoading } = useSaldosCuentas()
  const registrar = useRegistrarMovimientoCuenta()
  const avisar = useAviso()
  const activas = (cuentas ?? []).filter((c) => c.activa)
  const [tipo, setTipo] = useState<Tipo>('transferencia')
  const [desdeId, setDesdeId] = useState(params.desde ?? '')
  const [haciaId, setHaciaId] = useState('')
  const [monto, setMonto] = useState('')
  const [montoDestino, setMontoDestino] = useState('')
  const [fecha, setFecha] = useState(hoyLocal())
  const [descripcion, setDescripcion] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const desde = activas.find((c) => c.id === desdeId)
  const hacia = activas.find((c) => c.id === haciaId)
  const cambiaMoneda = tipo === 'transferencia' && desde && hacia && desde.moneda !== hacia.moneda
  const opciones = activas.map((c) => ({
    valor: c.id,
    etiqueta: c.moneda === 'USD' ? `${c.nombre} (USD)` : c.nombre,
  }))

  const guardar = async () => {
    setError(null)
    try {
      const valor = leerMonto(monto)
      let mov: MovimientoCuentaNuevo
      if (tipo === 'transferencia') {
        if (!desde || !hacia) throw new Error('Elegí las dos cuentas.')
        mov = armarTransferencia({
          desde,
          hacia,
          monto: valor,
          montoDestino: leerMonto(montoDestino),
          fecha,
          descripcion,
        })
      } else {
        const cuenta = tipo === 'egreso' ? desde : hacia
        if (!cuenta) throw new Error('Elegí la cuenta.')
        if (!(valor > 0)) throw new Error('El monto debe ser mayor a 0.')
        mov = {
          tipo,
          desde_cuenta_id: tipo === 'egreso' ? cuenta.id : null,
          hacia_cuenta_id: tipo === 'ingreso' ? cuenta.id : null,
          monto: valor,
          fecha,
          descripcion: descripcion.trim() || null,
        }
      }
      await registrar.mutateAsync(mov)
      router.back()
      avisar('Movimiento registrado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (activas.length === 0) {
    return (
      <Formulario>
        <Stack.Screen options={{ title: 'Transferir' }} />
        <Texto tenue>Primero cargá una cuenta.</Texto>
      </Formulario>
    )
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={registrar.isPending ? 'Guardando…' : 'Registrar'}
            desactivado={registrar.isPending}
            onPress={guardar}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: 'Transferir' }} />
      <Segmentado
        etiquetaAccesible="Qué querés registrar"
        opciones={TIPOS}
        valor={tipo}
        onCambio={setTipo}
      />
      <MontoPrincipal
        etiqueta={cambiaMoneda ? `Sale (${desde?.moneda === 'USD' ? 'USD' : '$'})` : 'Monto'}
        value={monto}
        onChangeText={setMonto}
        placeholder="0"
      />
      {tipo !== 'ingreso' && (
        <Campo etiqueta="Desde">
          <Chips
            etiquetaAccesible="Desde"
            opciones={opciones}
            valor={desdeId}
            onCambio={setDesdeId}
          />
        </Campo>
      )}
      {tipo !== 'egreso' && (
        <Campo etiqueta="Hacia">
          <Chips
            etiquetaAccesible="Hacia"
            opciones={opciones}
            valor={haciaId}
            onCambio={setHaciaId}
          />
        </Campo>
      )}
      {cambiaMoneda && (
        <CampoMonto
          etiqueta={`Entra (${hacia?.moneda === 'USD' ? 'USD' : '$'})`}
          value={montoDestino}
          onChangeText={setMontoDestino}
          placeholder="0,00"
        />
      )}
      <CampoTexto
        etiqueta="Descripción (opcional)"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder={tipo === 'egreso' ? 'Pago resumen Visa' : ''}
      />
      <CampoFecha value={fecha} onChange={setFecha} />
    </Formulario>
  )
}
