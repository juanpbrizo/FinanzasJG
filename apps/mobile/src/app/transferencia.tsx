import { useState } from 'react'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, periodoActual } from '@finanzasjg/core/formatters'
import {
  useFondosMensuales,
  usePeriodo,
  useResumenPeriodo,
  useTransferirFondos,
} from '@finanzasjg/core/presupuesto/hooks'
import {
  SIN_ASIGNAR,
  errorAlMover,
  faltanteDelFondo,
  origenesDePlata,
} from '@finanzasjg/core/presupuesto/moverPlata'
import { Chips } from '../componentes/Chips'
import { CampoTexto, Formulario, MensajeError, montoParaEditar } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

/** Pasar plata a un fondo: desde lo sin asignar del mes o desde otro fondo. */
export default function PantallaTransferencia() {
  const params = useLocalSearchParams<{ periodo?: string; destino?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: resumen, isLoading: cargandoResumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)
  const transferir = useTransferirFondos()

  // null = todavia no lo toco: se usa la sugerencia.
  const [origenElegido, setOrigen] = useState<string | null>(null)
  const [destino, setDestino] = useState(params.destino ?? '')
  const [montoEscrito, setMonto] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading || cargandoResumen) return <Cargando />

  const origenes = origenesDePlata(resumen, fondos)
  const origen = origenElegido ?? (origenes[0].disponible > 0 ? SIN_ASIGNAR : '')
  const datosOrigen = origenes.find((o) => o.id === origen)
  const fondoDestino = fondos?.find((f) => f.id === destino)
  const faltante = faltanteDelFondo(fondoDestino)
  const monto = montoEscrito ?? montoParaEditar(faltante)

  const guardar = async () => {
    setError(null)
    const valor = leerMonto(monto)
    const problema = errorAlMover(origenes, { origenId: origen, destinoId: destino, monto: valor })
    if (problema) return setError(problema)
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
        <Chips
          etiquetaAccesible="Desde"
          opciones={origenes
            .filter((o) => o.id !== destino)
            .map((o) => ({ valor: o.id, etiqueta: o.nombre }))}
          valor={origen}
          onCambio={setOrigen}
        />
      </Campo>
      {datosOrigen && (
        <Texto variante="chico" tenue>
          Disponible en {datosOrigen.nombre}: {formatCurrency(datosOrigen.disponible)}
        </Texto>
      )}
      <Campo etiqueta="Hacia">
        <Chips
          etiquetaAccesible="Hacia"
          opciones={(fondos ?? [])
            .filter((f) => f.id !== origen)
            .map((f) => ({ valor: f.id, etiqueta: f.nombre }))}
          valor={destino}
          onCambio={setDestino}
        />
      </Campo>
      {faltante > 0 && (
        <Texto variante="chico" tenue>
          {fondoDestino?.nombre} está pasado por {formatCurrency(faltante)}
        </Texto>
      )}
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
        placeholder="Me pasé con el súper"
      />
      <MensajeError>{error}</MensajeError>
      <Boton
        titulo={transferir.isPending ? 'Moviendo…' : 'Pasar plata'}
        desactivado={transferir.isPending}
        onPress={guardar}
      />
    </Formulario>
  )
}
