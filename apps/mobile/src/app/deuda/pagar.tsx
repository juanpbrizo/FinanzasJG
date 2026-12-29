import { useState, type ReactNode } from 'react'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import {
  cuentasParaPagar,
  errorDelPago,
  origenDelPago,
  pagaDeMas,
} from '@finanzasjg/core/deudas/calcular'
import { useDeudas, usePagarDeuda } from '@finanzasjg/core/deudas/hooks'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { pesosDelPase } from '@finanzasjg/core/frascos/calcular'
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

/** Paga una deuda desde "sin asignar" o un fondo. Baja lo que se debe. */
export default function PantallaPagarDeuda({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{ id?: string; periodo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: todas, isLoading } = useDeudas()
  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos } = useFondosMensuales(periodoData?.id)
  const { data: cotizaciones } = useCotizaciones()
  const { data: cuentas } = useSaldosCuentas()
  const pagar = usePagarDeuda()
  const avisar = useAviso()
  const identidad = useIdentidadFondo()

  const [elegida, setElegida] = useState(params.id ?? '')
  const [monto, setMonto] = useState('')
  // null = todavia no lo toco: se usa la sugerencia.
  const [origenElegido, setOrigenElegido] = useState<string | null>(null)
  const [tipoCotizacion, setTipoCotizacion] = useState<TipoCotizacionGasto>('mep')
  const [cotizacionManual, setCotizacionManual] = useState('')
  const [cuentaId, setCuentaId] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [deMas, setDeMas] = useState(false)

  if (!session) return <Redirect href="/login" />
  if (isLoading || cargandoPeriodo) return <Cargando />

  const titulo = <Stack.Screen options={{ title: 'Pagar una deuda' }} />
  const deudas = (todas ?? []).filter((d) => d.saldo > 0 || d.id === params.id)
  if (!periodoData || periodoData.estado === 'cerrado' || deudas.length === 0) {
    return (
      <Formulario>
        {titulo}
        {cabecera}
        <Texto tenue>
          {deudas.length === 0
            ? 'No te queda ninguna deuda por pagar.'
            : periodoData
              ? `${formatMonthLabel(periodo)} está cerrado: reabrilo para registrar pagos.`
              : `Todavía no armaste ${formatMonthLabel(periodo)}: hacelo para registrar pagos.`}
        </Texto>
      </Formulario>
    )
  }

  // Con una sola deuda no hace falta elegirla.
  const deuda =
    deudas.find((d) => d.id === elegida) ?? (deudas.length === 1 ? deudas[0] : undefined)
  const enDolares = deuda?.moneda === 'USD'
  const cotizacion =
    tipoCotizacion === 'manual'
      ? leerMonto(cotizacionManual)
      : (cotizaciones?.[tipoCotizacion]?.valor ?? NaN)
  const pesos = enDolares ? pesosDelPase('USD', leerMonto(monto), cotizacion) : null
  const origenes = origenesDePlata(resumen, fondos)
  const origenId = origenElegido ?? origenDelPago(deuda, fondos)
  const origen = origenes.find((o) => o.id === origenId)
  const cuentasPosibles = cuentasParaPagar(cuentas, deuda?.moneda)

  const alCambiar =
    <T,>(poner: (v: T) => void) =>
    (v: T) => {
      poner(v)
      setError(null)
      setDeMas(false)
    }

  const enviar = async (valor: number) => {
    setError(null)
    setDeMas(false)
    if (pagaDeMas(deuda, valor)) return setDeMas(true)
    const problema = errorDelPago(deuda, { monto: valor, cotizacion, origen })
    if (problema || !deuda) return setError(problema)
    try {
      await pagar.mutateAsync({
        deuda,
        periodoId: periodoData.id,
        monto: valor,
        origenId,
        cotizacion,
        tipoCotizacion,
        cuentaId: cuentasPosibles.some((c) => c.id === cuentaId) ? cuentaId : undefined,
        nota,
      })
      volver()
      const queda = Math.round((deuda.saldo - valor) * 100) / 100
      avisar(
        queda > 0
          ? `Pagaste ${formatEnMoneda(deuda.moneda, valor)}. Te quedan ${formatEnMoneda(deuda.moneda, queda)}`
          : `Terminaste de pagar ${deuda.nombre}`,
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const pie = (
    <>
      <MensajeError>{error}</MensajeError>
      {deMas && deuda ? (
        <>
          <Texto style={{ fontWeight: '600' }}>
            Es más de lo que debés: de {deuda.nombre} faltan{' '}
            {formatEnMoneda(deuda.moneda, deuda.saldo)}.
          </Texto>
          <Boton
            titulo="Pagar solo lo que falta"
            desactivado={pagar.isPending}
            onPress={() => void enviar(deuda.saldo)}
          />
        </>
      ) : (
        <Boton
          titulo={pagar.isPending ? 'Guardando…' : 'Registrar pago'}
          desactivado={pagar.isPending}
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
      {params.id && deuda ? (
        <Texto tenue>
          {deuda.nombre}: debés {formatEnMoneda(deuda.moneda, deuda.saldo)}.
        </Texto>
      ) : (
        <Campo etiqueta="Deuda">
          <Chips
            etiquetaAccesible="Deuda"
            opciones={deudas.map((d) => ({
              valor: d.id,
              etiqueta: d.nombre,
              identidad: identidad(d.nombre),
            }))}
            valor={deuda?.id ?? ''}
            onCambio={(v) => {
              setOrigenElegido(null)
              alCambiar(setElegida)(v)
            }}
          />
          {deuda && (
            <Texto variante="chico" tenue>
              Debés {formatEnMoneda(deuda.moneda, deuda.saldo)}.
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
              : `Se descuentan ${formatCurrency(pesos)} de lo disponible.`}
          </Texto>
        </>
      )}
      <Campo etiqueta="De dónde sale">
        <Chips
          etiquetaAccesible="De dónde sale"
          opciones={origenes.map((o) => ({
            valor: o.id,
            etiqueta: o.nombre,
            identidad: o.id === SIN_ASIGNAR ? undefined : identidad(o.nombre),
          }))}
          valor={origenId}
          onCambio={alCambiar(setOrigenElegido)}
        />
        {origen && (
          <Texto variante="chico" tenue>
            Hay {formatCurrency(origen.disponible)} en {origen.nombre}.
          </Texto>
        )}
      </Campo>
      {cuentasPosibles.length > 0 && (
        <Campo etiqueta="Cuenta con la que pagás (opcional)">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={[
              { valor: '', etiqueta: 'Sin cuenta' },
              ...cuentasPosibles.map((c) => ({ valor: c.id, etiqueta: c.nombre })),
            ]}
            valor={cuentaId}
            onCambio={alCambiar(setCuentaId)}
          />
        </Campo>
      )}
      <CampoTexto
        etiqueta="Nota (opcional)"
        value={nota}
        onChangeText={setNota}
        placeholder="Cuota de enero"
      />
    </Formulario>
  )
}
