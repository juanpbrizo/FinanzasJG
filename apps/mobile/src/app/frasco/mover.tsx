import { useState, type ReactNode } from 'react'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import {
  errorDelPase,
  excesoDelTope,
  faltaParaElTope,
  pesosDelPase,
} from '@finanzasjg/core/frascos/calcular'
import { useFrascos, useMoverPlataFrasco } from '@finanzasjg/core/frascos/hooks'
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
import {
  nombreSinAsignar,
  origenesDePlata,
  SIN_ASIGNAR,
} from '@finanzasjg/core/presupuesto/moverPlata'
import { useAviso } from '../../componentes/Aviso'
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

/** Guardar plata en un frasco, o sacarla para que vuelva a estar disponible. */
export default function PantallaMoverFrasco({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{
    id?: string
    sentido?: 'guardar' | 'sacar'
    monto?: string
    periodo?: string
  }>()
  const sentido = params.sentido === 'sacar' ? 'sacar' : 'guardar'
  const guardar = sentido === 'guardar'
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: frascos, isLoading } = useFrascos()
  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos } = useFondosMensuales(periodoData?.id)
  const { data: cotizaciones } = useCotizaciones()
  const mover = useMoverPlataFrasco()
  const avisar = useAviso()
  const identidad = useIdentidadFondo()

  const [elegido, setElegido] = useState(params.id ?? '')
  const [monto, setMonto] = useState(montoParaEditar(params.monto))
  const [origenId, setOrigenId] = useState(SIN_ASIGNAR)
  const [tipoCotizacion, setTipoCotizacion] = useState<TipoCotizacionGasto>('mep')
  const [cotizacionManual, setCotizacionManual] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [exceso, setExceso] = useState<ReturnType<typeof excesoDelTope>>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading || cargandoPeriodo) return <Cargando />

  const titulo = (
    <Stack.Screen options={{ title: guardar ? 'Guardar en un frasco' : 'Sacar de un frasco' }} />
  )
  if (!periodoData || periodoData.estado === 'cerrado') {
    return (
      <Formulario>
        {titulo}
        {cabecera}
        <Texto tenue>
          {periodoData
            ? `${formatMonthLabel(periodo)} está cerrado: reabrilo para guardar o sacar plata.`
            : `Todavía no armaste ${formatMonthLabel(periodo)}: hacelo para guardar o sacar plata.`}
        </Texto>
      </Formulario>
    )
  }

  // Con un solo frasco no hace falta elegirlo.
  const frasco =
    frascos?.find((f) => f.id === elegido) ?? (frascos?.length === 1 ? frascos[0] : undefined)
  const enDolares = frasco?.moneda === 'USD'
  const cotizacion =
    tipoCotizacion === 'manual'
      ? leerMonto(cotizacionManual)
      : (cotizaciones?.[tipoCotizacion]?.valor ?? NaN)
  const pesos = enDolares ? pesosDelPase('USD', leerMonto(monto), cotizacion) : null
  const falta = frasco ? faltaParaElTope(frasco) : null
  const origenes = origenesDePlata(resumen, fondos)
  const origen = origenes.find((o) => o.id === origenId)

  const alCambiar =
    <T,>(poner: (v: T) => void) =>
    (v: T) => {
      poner(v)
      setError(null)
      setExceso(null)
    }

  const enviar = async (valor: number, topeNuevo?: number) => {
    const problema = errorDelPase(frasco, { sentido, monto: valor, cotizacion, origen })
    setError(problema)
    if (problema || !frasco) return
    const seExcede = guardar && !topeNuevo ? excesoDelTope(frasco, valor) : null
    setExceso(seExcede)
    if (seExcede) return
    try {
      await mover.mutateAsync({
        frasco,
        periodoId: periodoData.id,
        sentido,
        monto: valor,
        origenId,
        cotizacion,
        tipoCotizacion,
        nota,
        topeNuevo,
      })
      volver()
      const texto = formatEnMoneda(frasco.moneda, valor)
      avisar(
        guardar ? `Guardaste ${texto} en ${frasco.nombre}` : `Sacaste ${texto}. Ya está disponible`,
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const pie = (
    <>
      <MensajeError>{error}</MensajeError>
      {exceso && frasco ? (
        <>
          <Texto style={{ fontWeight: '600' }}>
            {exceso.falta > 0
              ? `Te pasás del tope: a ${frasco.nombre} le faltan ${formatEnMoneda(frasco.moneda, exceso.falta)}.`
              : `${frasco.nombre} ya está lleno.`}
          </Texto>
          {exceso.falta > 0 && (
            <Boton
              titulo="Guardar solo lo que falta"
              desactivado={mover.isPending}
              onPress={() => void enviar(exceso.falta)}
            />
          )}
          <Boton
            titulo={`Subir el tope a ${formatEnMoneda(frasco.moneda, exceso.topeNuevo)}`}
            variante="secundario"
            desactivado={mover.isPending}
            onPress={() => void enviar(leerMonto(monto), exceso.topeNuevo)}
          />
        </>
      ) : (
        <Boton
          titulo={
            mover.isPending ? 'Guardando…' : guardar ? 'Guardar en el frasco' : 'Sacar del frasco'
          }
          desactivado={mover.isPending}
          onPress={() => void enviar(leerMonto(monto))}
        />
      )}
    </>
  )

  return (
    <Formulario pie={pie}>
      {titulo}
      {cabecera}
      <MontoPrincipal
        etiqueta={enDolares ? 'Monto en dólares' : 'Monto'}
        value={monto}
        onChangeText={alCambiar(setMonto)}
        placeholder="0"
        autoFocus
      />
      {params.id && frasco ? (
        <Texto tenue>
          {frasco.nombre}: hay {formatEnMoneda(frasco.moneda, frasco.saldo)}
          {guardar && falta !== null && falta > 0
            ? ` y faltan ${formatEnMoneda(frasco.moneda, falta)}`
            : ''}
          .
        </Texto>
      ) : (
        <Campo etiqueta="Frasco">
          <Chips
            etiquetaAccesible="Frasco"
            opciones={(frascos ?? []).map((f) => ({
              valor: f.id,
              etiqueta: f.nombre,
              identidad: identidad(f.nombre),
            }))}
            valor={frasco?.id ?? ''}
            onCambio={alCambiar(setElegido)}
          />
          {falta !== null && falta > 0 && (
            <Texto variante="chico" tenue>
              Faltan {formatEnMoneda(frasco?.moneda, falta)} para el tope.
            </Texto>
          )}
        </Campo>
      )}
      {enDolares && (
        <>
          <Campo etiqueta="Dólar">
            <Chips
              etiquetaAccesible="Tipo de dólar"
              opciones={Object.entries(NOMBRE_COTIZACION).map(([valor, etiqueta]) => ({
                valor,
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
              : guardar
                ? `Se descuentan ${formatCurrency(pesos)} de lo disponible.`
                : `Vuelven ${formatCurrency(pesos)} a lo disponible.`}
          </Texto>
        </>
      )}
      {guardar ? (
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
          La plata vuelve a «{nombreSinAsignar(!!resumen?.sinFondos)}» de este mes. No cuenta como
          un ingreso.
        </Texto>
      )}
      <CampoTexto
        etiqueta={guardar ? 'Nota (opcional)' : 'Para qué la sacás (opcional)'}
        value={nota}
        onChangeText={setNota}
        placeholder={guardar ? '' : 'Arreglo del auto'}
      />
    </Formulario>
  )
}
