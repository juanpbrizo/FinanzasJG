import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal } from '@finanzasjg/core/formatters'
import type { Capitalizacion, Inversion } from '@finanzasjg/core/inversiones/calcular'
import {
  useActualizarInversion,
  useCrearInversion,
  useEliminarInversion,
  useInversiones,
} from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda, type Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../../componentes/Aviso'
import { CampoFecha } from '../../componentes/CampoFecha'
import { CampoCapitalizacion } from '../../componentes/ControlesProyeccion'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../../componentes/Formulario'
import { Segmentado } from '../../componentes/Segmentado'
import { Boton, Cargando, Interruptor, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { leerMonto, montoParaEditar } from '../../lib/monto'

/** Lo que manda el simulador: su capital se invierte después de crearla. */
type Simulada = {
  capital?: string
  aporte?: string
  tna?: string
  capitalizacion?: string
  moneda?: Moneda
}

export default function PantallaEditarInversion() {
  const { id, ...simulada } = useLocalSearchParams<{ id?: string } & Simulada>()
  const { session } = useAuth()
  const { data: inversiones, isLoading } = useInversiones()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = id ? inversiones?.find((i) => i.id === id) : undefined
  return (
    <>
      <Stack.Screen options={{ title: original ? 'Editar inversión' : 'Nueva inversión' }} />
      <FormularioInversion original={original} simulada={simulada} />
    </>
  )
}

function FormularioInversion({ original, simulada }: { original?: Inversion; simulada: Simulada }) {
  const crear = useCrearInversion()
  const actualizar = useActualizarInversion()
  const eliminar = useEliminarInversion()
  const avisar = useAviso()
  const aporteInicial = original?.aporteAutomatico ?? (Number(simulada.aporte) || null)
  const capitalSimulado = Number(simulada.capital) || 0
  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [moneda, setMoneda] = useState<Moneda>(original?.moneda ?? simulada.moneda ?? 'ARS')
  const [tna, setTna] = useState(
    // montoParaEditar deja vacío el 0, que acá es una tasa válida.
    original?.tna === 0 ? '0' : montoParaEditar(original?.tna ?? simulada.tna),
  )
  const [capitalizacion, setCapitalizacion] = useState<Capitalizacion>(
    original?.capitalizacion ?? ((Number(simulada.capitalizacion) || 6) as Capitalizacion),
  )
  const [inicial, setInicial] = useState('')
  const [desde, setDesde] = useState(hoyLocal())
  const [automatico, setAutomatico] = useState(aporteInicial !== null)
  const [aporte, setAporte] = useState(montoParaEditar(aporteInicial))
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending
  const capitalInicial = inicial.trim() ? leerMonto(inicial) : 0

  const guardar = async () => {
    setError(null)
    const datos = {
      nombre,
      tna: leerMonto(tna),
      capitalizacion,
      aporteAutomatico: automatico ? leerMonto(aporte) : null,
    }
    try {
      if (original) {
        await actualizar.mutateAsync({ id: original.id, datos })
        router.back()
        avisar('Cambios guardados')
        return
      }
      const id = await crear.mutateAsync({ ...datos, moneda, capitalInicial, fechaInicio: desde })
      if (capitalSimulado > 0 && capitalInicial === 0)
        router.replace({
          pathname: '/inversion/mover',
          params: { id, monto: String(capitalSimulado) },
        })
      else router.dismissTo({ pathname: '/cuentas', params: { seccion: 'inversiones' } })
      avisar('Inversión creada')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      'Eliminar inversión',
      `¿Eliminar "${original.nombre}"? Los meses en los que invertiste no cambian.`,
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.dismissTo({ pathname: '/cuentas', params: { seccion: 'inversiones' } })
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
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear inversión'}
            desactivado={ocupado}
            onPress={() => void guardar()}
          />
        </>
      }
    >
      <MontoPrincipal
        etiqueta="TNA estimada (%)"
        value={tna}
        onChangeText={setTna}
        placeholder="0"
        accion={
          <Segmentado
            compacto
            etiquetaAccesible="Moneda"
            opciones={[
              { valor: 'ARS', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
            valor={moneda}
            onCambio={setMoneda}
            desactivado={!!original}
          />
        }
      />
      <CampoTexto
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Plazo fijo, acciones…"
      />
      <CampoCapitalizacion valor={capitalizacion} onCambio={setCapitalizacion} />
      <Interruptor
        titulo="Invertir solo todos los meses"
        detalle="Se hace al armar el mes. Si no alcanza, queda pendiente y te avisa."
        valor={automatico}
        onCambio={setAutomatico}
      />
      {automatico && (
        <CampoMonto
          etiqueta={`Monto por mes${moneda === 'USD' ? ' (USD)' : ''}`}
          value={aporte}
          onChangeText={setAporte}
          placeholder="0,00"
        />
      )}
      {!original && (
        <>
          <CampoMonto
            etiqueta="Plata que ya tenías invertida (opcional)"
            value={inicial}
            onChangeText={setInicial}
            placeholder="0,00"
          />
          <Texto variante="chico" tenue>
            {capitalSimulado > 0
              ? `No se descuenta del mes. Si los ${formatEnMoneda(moneda, capitalSimulado)} todavía no los invertiste, dejalo vacío: después elegís de dónde salen.`
              : 'No se descuenta del mes. Si la plata sale de este mes, dejalo vacío y después tocá Invertir.'}
          </Texto>
          {capitalInicial > 0 && (
            <CampoFecha
              etiqueta="Desde qué día tenías ese monto"
              value={desde}
              onChange={setDesde}
            />
          )}
        </>
      )}
      {original && (
        <Boton
          titulo="Eliminar inversión"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={() => void borrar()}
        />
      )}
    </Formulario>
  )
}
