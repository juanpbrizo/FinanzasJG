import { useState } from 'react'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, periodoActual } from '@finanzasjg/core/formatters'
import { estadoFondo } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useFondosMensuales,
  usePeriodo,
  useTransferirFondos,
} from '@finanzasjg/core/presupuesto/hooks'
import { Chips } from '../componentes/Chips'
import { CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

/** Mover presupuesto de un fondo a otro dentro del mes. */
export default function PantallaTransferencia() {
  const params = useLocalSearchParams<{ periodo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)
  const transferir = useTransferirFondos()

  const [origen, setOrigen] = useState('')
  const [destino, setDestino] = useState('')
  const [monto, setMonto] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const opciones = (fondos ?? []).map((f) => ({ valor: f.id, etiqueta: f.nombre }))
  const fondoOrigen = fondos?.find((f) => f.id === origen)
  const disponible = fondoOrigen ? estadoFondo(fondoOrigen).disponible : null

  const guardar = async () => {
    setError(null)
    const valor = leerMonto(monto)
    if (!origen || !destino) return setError('Elegí el fondo de origen y el de destino.')
    if (origen === destino) return setError('El origen y el destino tienen que ser distintos.')
    if (!Number.isFinite(valor) || valor <= 0) return setError('El monto debe ser mayor a 0.')
    if (!periodoData) return setError('El mes todavía no está armado.')
    try {
      await transferir.mutateAsync({
        periodo_id: periodoData.id,
        origen_id: origen,
        destino_id: destino,
        monto: valor,
        motivo: motivo.trim() || undefined,
      })
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      <Campo etiqueta="Desde">
        <Chips etiquetaAccesible="Desde" opciones={opciones} valor={origen} onCambio={setOrigen} />
      </Campo>
      {disponible !== null && (
        <Texto variante="chico" tenue>
          Disponible en {fondoOrigen?.nombre}: {formatCurrency(disponible)}
        </Texto>
      )}
      <Campo etiqueta="Hacia">
        <Chips
          etiquetaAccesible="Hacia"
          opciones={opciones.filter((o) => o.valor !== origen)}
          valor={destino}
          onCambio={setDestino}
        />
      </Campo>
      <CampoTexto
        etiqueta="Monto"
        grande
        value={monto}
        onChangeText={setMonto}
        keyboardType="decimal-pad"
        placeholder="0,00"
      />
      <CampoTexto
        etiqueta="Motivo (opcional)"
        value={motivo}
        onChangeText={setMotivo}
        placeholder="Reasignación de fondos"
      />
      <MensajeError>{error}</MensajeError>
      <Boton
        titulo={transferir.isPending ? 'Moviendo…' : 'Mover plata'}
        desactivado={transferir.isPending}
        onPress={guardar}
      />
    </Formulario>
  )
}
