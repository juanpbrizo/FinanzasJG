import { useState, type ReactNode } from 'react'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import {
  formatCurrency,
  formatMonthLabel,
  hoyLocal,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { errorDelPase, pesosDelPase } from '@finanzasjg/core/frascos/calcular'
import { useInversiones, useMoverPlataInversion } from '@finanzasjg/core/inversiones/hooks'
import {
  formatEnMoneda,
  NOMBRE_COTIZACION,
  type TipoCotizacionGasto,
} from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import {
  useFondosMensuales,
  usePeriodo,
  useResumenPeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { origenesDePlata, SIN_ASIGNAR } from '@finanzasjg/core/presupuesto/moverPlata'
import { useAviso } from '../../componentes/Aviso'
import { CampoFecha } from '../../componentes/CampoFecha'
import { Chips } from '../../componentes/Chips'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { useIdentidadFondo } from '../../lib/identidad'
import { leerMonto, montoParaEditar } from '../../lib/monto'
import { volver } from '../../lib/volver'

/** Invertir plata del mes, o retirarla para que vuelva a estar disponible. */
export default function PantallaMoverInversion({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{
    id?: string
    sentido?: 'invertir' | 'retirar'
    monto?: string
    periodo?: string
  }>()
  const sentido = params.sentido === 'retirar' ? 'retirar' : 'invertir'
  const invertir = sentido === 'invertir'
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: inversiones, isLoading } = useInversiones()
  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos } = useFondosMensuales(periodoData?.id)
  const { data: cotizaciones } = useCotizaciones()
  const mover = useMoverPlataInversion()
  const avisar = useAviso()
  const identidad = useIdentidadFondo()

  const [elegida, setElegida] = useState(params.id ?? '')
  const [monto, setMonto] = useState(montoParaEditar(params.monto))
  const [fecha, setFecha] = useState(hoyLocal())
  const [origenId, setOrigenId] = useState(SIN_ASIGNAR)
  const [tipoCotizacion, setTipoCotizacion] = useState<TipoCotizacionGasto>('mep')
  const [cotizacionManual, setCotizacionManual] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading || cargandoPeriodo) return <Cargando />

  const titulo = <Stack.Screen options={{ title: invertir ? 'Invertir' : 'Retirar plata' }} />
  if (!periodoData || periodoData.estado === 'cerrado') {
    return (
      <Formulario>
        {titulo}
        {cabecera}
        <Texto tenue>
          {periodoData
            ? `${formatMonthLabel(periodo)} está cerrado: reabrilo para invertir o retirar.`
            : `Todavía no armaste ${formatMonthLabel(periodo)}: hacelo para invertir o retirar.`}
        </Texto>
      </Formulario>
    )
  }

  // Con una sola inversión no hace falta elegirla.
  const inversion =
    inversiones?.find((i) => i.id === elegida) ??
    (inversiones?.length === 1 ? inversiones[0] : undefined)
  const enDolares = inversion?.moneda === 'USD'
  const cotizacion =
    tipoCotizacion === 'manual'
      ? leerMonto(cotizacionManual)
      : (cotizaciones?.[tipoCotizacion]?.valor ?? NaN)
  const valor = leerMonto(monto)
  const pesos = enDolares ? pesosDelPase('USD', valor, cotizacion) : null
  const origenes = origenesDePlata(resumen, fondos)
  const origen = origenes.find((o) => o.id === origenId)

  const alCambiar =
    <T,>(poner: (v: T) => void) =>
    (v: T) => {
      poner(v)
      setError(null)
    }

  const enviar = async () => {
    if (!inversion) {
      setError('Elegí una inversión.')
      return
    }
    const problema = errorDelPase(
      { nombre: inversion.nombre, moneda: inversion.moneda, saldo: inversion.capital },
      { sentido: invertir ? 'guardar' : 'sacar', monto: valor, cotizacion, origen },
    )
    setError(problema)
    if (problema) return
    try {
      await mover.mutateAsync({
        inversion,
        periodoId: periodoData.id,
        sentido,
        monto: valor,
        fecha,
        origenId,
        cotizacion,
        tipoCotizacion,
        nota,
      })
      volver()
      const texto = formatEnMoneda(inversion.moneda, valor)
      avisar(
        invertir
          ? `Invertiste ${texto} en ${inversion.nombre}`
          : `Retiraste ${texto}. Ya está disponible`,
      )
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
            titulo={mover.isPending ? 'Guardando…' : invertir ? 'Invertir' : 'Retirar'}
            desactivado={mover.isPending}
            onPress={() => void enviar()}
          />
        </>
      }
    >
      {titulo}
      {cabecera}
      <MontoPrincipal
        etiqueta={enDolares ? 'Monto en dólares' : 'Monto'}
        value={monto}
        onChangeText={alCambiar(setMonto)}
        placeholder="0"
        autoFocus
      />
      {params.id && inversion ? (
        <Texto tenue>
          {inversion.nombre}: hay {formatEnMoneda(inversion.moneda, inversion.capital)}.
        </Texto>
      ) : (
        <Campo etiqueta="Inversión">
          <Chips
            etiquetaAccesible="Inversión"
            opciones={(inversiones ?? []).map((i) => ({ valor: i.id, etiqueta: i.nombre }))}
            valor={inversion?.id ?? ''}
            onCambio={alCambiar(setElegida)}
          />
        </Campo>
      )}
      {enDolares && (
        <>
          <Campo etiqueta="Dólar">
            <Chips
              etiquetaAccesible="Tipo de dólar"
              opciones={Object.entries(NOMBRE_COTIZACION).map(([v, etiqueta]) => ({
                valor: v,
                etiqueta,
              }))}
              valor={tipoCotizacion}
              onCambio={alCambiar((v: string) => setTipoCotizacion(v as TipoCotizacionGasto))}
            />
          </Campo>
          <CampoMonto
            etiqueta="Cotización"
            value={tipoCotizacion === 'manual' ? cotizacionManual : montoParaEditar(cotizacion)}
            onChangeText={alCambiar((v: string) => {
              setTipoCotizacion('manual')
              setCotizacionManual(v)
            })}
          />
          <Texto tenue>
            {pesos === null
              ? 'Cargá el monto y la cotización para ver cuánto es en pesos.'
              : invertir
                ? `Se descuentan ${formatCurrency(pesos)} de lo disponible.`
                : `Vuelven ${formatCurrency(pesos)} a lo disponible.`}
          </Texto>
        </>
      )}
      {invertir ? (
        <Campo etiqueta="De dónde sale">
          <Chips
            etiquetaAccesible="De dónde sale"
            opciones={origenes.map((o) => ({
              valor: o.id,
              etiqueta: o.nombre,
              identidad: o.id === SIN_ASIGNAR ? undefined : identidad(o.nombre),
            }))}
            valor={origenId}
            onCambio={alCambiar(setOrigenId)}
          />
          {origen && (
            <Texto variante="chico" tenue>
              Hay {formatCurrency(origen.disponible)} en {origen.nombre}.
            </Texto>
          )}
        </Campo>
      ) : (
        <Texto tenue>
          La plata vuelve a «Sin asignar» de este mes. No cuenta como un ingreso. Si tu inversión
          cambió de valor, ajustá primero el capital.
        </Texto>
      )}
      <CampoFecha value={fecha} onChange={alCambiar(setFecha)} />
      <CampoTexto etiqueta="Nota (opcional)" value={nota} onChangeText={setNota} />
    </Formulario>
  )
}
