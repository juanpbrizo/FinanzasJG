import Ionicons from '@expo/vector-icons/Ionicons'
import { useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import {
  formatCurrency,
  formatMonthLabel,
  hoyLocal,
  parseLocalDate,
  toPeriodo,
} from '@finanzasjg/core/formatters'
import {
  aPesos,
  formatUsd,
  NOMBRE_COTIZACION,
  type Moneda,
  type TipoCotizacionGasto,
} from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import {
  calcularPrimerPeriodoImpacto,
  generarPeriodosCuotas,
} from '@finanzasjg/core/tarjetas/calcularImpacto'
import {
  useCompraCuota,
  useEditarCompraCuotas,
  useRegistrarCompraCuotas,
  useTarjetas,
} from '@finanzasjg/core/tarjetas/hooks'
import { CampoFecha } from '../../componentes/CampoFecha'
import { Segmentado } from '../../componentes/Segmentado'
import { Chips } from '../../componentes/Chips'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { SelectorCategoria } from '../../componentes/SelectorCategoria'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../../componentes/Formulario'
import { useAviso } from '../../componentes/Aviso'
import { Boton, Campo, Cargando, Interruptor, Tarjeta, Texto, Vacio } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { leerMonto, montoParaEditar } from '../../lib/monto'
import { useColores } from '../../lib/tema'
import { volver } from '../../lib/volver'

const CUOTAS_FRECUENTES = ['1', '3', '6', '9', '12', '18']

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

type Compra = NonNullable<ReturnType<typeof useCompraCuota>['data']>
type TarjetaCredito = NonNullable<ReturnType<typeof useTarjetas>['data']>[number]

/** Registrar una compra con tarjeta en N cuotas, o corregirla si llega `id`. */
export default function PantallaNuevaCompra({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{ tarjeta?: string; id?: string }>()
  const { session } = useAuth()
  const { data: tarjetas, isLoading } = useTarjetas()
  const { data: compra, isLoading: cargandoCompra } = useCompraCuota(params.id)

  if (!session) return <Redirect href="/login" />
  if (isLoading || cargandoCompra) return <Cargando />
  if (params.id && !compra)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró la compra.
      </Texto>
    )
  return (
    <>
      <Stack.Screen options={{ title: params.id ? 'Editar compra' : 'Compra en cuotas' }} />
      <FormularioCompra
        cabecera={cabecera}
        original={params.id ? compra : undefined}
        tarjetas={tarjetas ?? []}
        tarjetaInicial={params.tarjeta}
      />
    </>
  )
}

/** Meses entre el primer vencimiento guardado y el que sugiere la tarjeta. */
function corrimientoGuardado(compra: Compra, tarjeta: TarjetaCredito | undefined): number {
  if (!tarjeta) return 0
  const guardado = parseLocalDate(compra.primer_periodo_impacto)
  const sugerido = calcularPrimerPeriodoImpacto(
    compra.fecha_compra,
    tarjeta.dia_cierre,
    tarjeta.mes_impacto_offset,
  )
  return (
    (guardado.getFullYear() - sugerido.getFullYear()) * 12 +
    guardado.getMonth() -
    sugerido.getMonth()
  )
}

function FormularioCompra({
  cabecera,
  original,
  tarjetas,
  tarjetaInicial,
}: {
  cabecera?: ReactNode
  original?: Compra
  tarjetas: TarjetaCredito[]
  tarjetaInicial?: string
}) {
  const c = useColores()
  const { data: plantilla } = useFondosPlantilla()
  const sinFondos = useSinFondos()
  const registrar = useRegistrarCompraCuotas()
  const editar = useEditarCompraCuotas()
  const avisar = useAviso()
  const guardando = registrar.isPending || editar.isPending

  const [tarjetaId, setTarjetaId] = useState(original?.tarjeta_id ?? tarjetaInicial ?? '')
  const [descripcion, setDescripcion] = useState(original?.descripcion ?? '')
  const [montoTotal, setMontoTotal] = useState(
    montoParaEditar(original?.moneda === 'USD' ? original.monto_original : original?.monto_total),
  )
  const [moneda, setMoneda] = useState<Moneda>(original?.moneda === 'USD' ? 'USD' : 'ARS')
  const [cotizacion, setCotizacion] = useState(montoParaEditar(original?.cotizacion))
  const [tipoCotizacion, setTipoCotizacion] = useState<TipoCotizacionGasto>(
    (original?.tipo_cotizacion as TipoCotizacionGasto | null | undefined) ?? 'tarjeta',
  )
  const { data: cotizaciones } = useCotizaciones()
  const [cuotas, setCuotas] = useState(original ? String(original.cantidad_cuotas) : '')
  const [fechaCompra, setFechaCompra] = useState(original?.fecha_compra ?? hoyLocal())
  // Meses de diferencia con el primer vencimiento sugerido (se puede correr a mano).
  const [corrimiento, setCorrimiento] = useState(() =>
    original
      ? corrimientoGuardado(
          original,
          tarjetas.find((t) => t.id === original.tarjeta_id),
        )
      : 0,
  )
  const [categoriaId, setCategoriaId] = useState(original?.categoria_plantilla_id ?? '')
  const [variable, setVariable] = useState(original?.es_monto_variable ?? false)
  const [error, setError] = useState<string | null>(null)

  const activas = tarjetas.filter((t) => t.activa || t.id === original?.tarjeta_id)
  const tarjeta = activas.find((t) => t.id === tarjetaId)
  const enDolares = moneda === 'USD'
  const montoEscrito = leerMonto(montoTotal)
  // Las cuotas y el presupuesto van siempre en pesos.
  const total = enDolares ? aPesos(montoEscrito, leerMonto(cotizacion)) : montoEscrito
  const cantidad = parseInt(cuotas, 10)

  // Primer vencimiento sugerido segun el cierre de la tarjeta.
  let primerPeriodo: Date | null = null
  if (tarjeta && /^\d{4}-\d{2}-\d{2}$/.test(fechaCompra)) {
    try {
      const sugerido = calcularPrimerPeriodoImpacto(
        fechaCompra,
        tarjeta.dia_cierre,
        tarjeta.mes_impacto_offset,
      )
      primerPeriodo = new Date(sugerido.getFullYear(), sugerido.getMonth() + corrimiento, 1)
    } catch {
      primerPeriodo = null
    }
  }
  const periodos =
    primerPeriodo && cantidad > 0 && total > 0 ? generarPeriodosCuotas(primerPeriodo, cantidad) : []

  const elegirCotizacion = (tipo: TipoCotizacionGasto) => {
    setTipoCotizacion(tipo)
    const valor = tipo === 'manual' ? undefined : cotizaciones?.[tipo]?.valor
    if (valor) setCotizacion(montoParaEditar(valor))
  }

  const elegirMoneda = (m: Moneda) => {
    setMoneda(m)
    if (m === 'USD' && !cotizacion) elegirCotizacion('tarjeta')
  }

  const guardar = async () => {
    setError(null)
    if (!tarjetaId) return setError('Elegí una tarjeta.')
    if (!descripcion.trim()) return setError('Falta la descripción.')
    if (!(montoEscrito > 0)) return setError('El monto total debe ser mayor a 0.')
    if (enDolares && !(leerMonto(cotizacion) > 0)) return setError('Cargá la cotización del dólar.')
    if (!Number.isInteger(cantidad) || cantidad < 1)
      return setError('La cantidad de cuotas debe ser 1 o más.')
    if (!primerPeriodo) return setError('Revisá la fecha de compra.')
    if (!categoriaId) {
      return setError(
        sinFondos
          ? 'Elegí el tag de la compra.'
          : plantilla?.length
            ? 'Elegí el fondo y la categoría donde se imputan las cuotas.'
            : 'No hay fondos en tu plantilla: creá uno en Ajustes › Fondos y categorías.',
      )
    }
    try {
      const payload = {
        tarjeta_id: tarjetaId,
        descripcion: descripcion.trim(),
        monto_total: total,
        cantidad_cuotas: cantidad,
        fecha_compra: fechaCompra,
        primer_periodo_impacto: toPeriodo(primerPeriodo),
        categoria_plantilla_id: categoriaId,
        es_monto_variable: variable,
        moneda,
        monto_original: enDolares ? montoEscrito : null,
        cotizacion: enDolares ? leerMonto(cotizacion) : null,
        tipo_cotizacion: enDolares ? tipoCotizacion : null,
      }
      if (original) await editar.mutateAsync({ compraId: original.id, payload })
      else await registrar.mutateAsync(payload)
      volver()
      avisar(original ? 'Cambios guardados' : 'Compra registrada')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (!activas.length) {
    return (
      <Formulario>
        {cabecera}
        <Vacio
          icono="card-outline"
          titulo="Primero cargá una tarjeta"
          detalle="Las compras en cuotas se suman al resumen de una tarjeta de crédito."
          accion="Nueva tarjeta"
          onAccion={() => router.replace('/tarjeta/editar')}
        />
      </Formulario>
    )
  }

  const cambiaPlan =
    original &&
    (total !== Number(original.monto_total) ||
      cantidad !== original.cantidad_cuotas ||
      (primerPeriodo && toPeriodo(primerPeriodo) !== original.primer_periodo_impacto))

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={guardando ? 'Guardando…' : original ? 'Guardar cambios' : 'Registrar compra'}
            desactivado={guardando}
            onPress={guardar}
          />
        </>
      }
    >
      {cabecera}
      <MontoPrincipal
        etiqueta={enDolares ? 'Total en dólares' : 'Monto total'}
        value={montoTotal}
        onChangeText={setMontoTotal}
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
            onCambio={elegirMoneda}
          />
        }
      />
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
              onCambio={(v) => elegirCotizacion(v as TipoCotizacionGasto)}
            />
          </Campo>
          <CampoMonto
            etiqueta="Cotización"
            value={cotizacion}
            onChangeText={(v) => {
              setCotizacion(v)
              setTipoCotizacion('manual')
            }}
          />
          <Texto variante="chico" tenue>
            {total > 0
              ? `Son ${formatCurrency(total)}. Todas las cuotas se calculan con esta cotización.`
              : 'Cargá el monto y la cotización para ver cuánto es en pesos.'}
          </Texto>
        </>
      )}
      <Campo etiqueta="Tarjeta">
        <Chips
          etiquetaAccesible="Tarjeta"
          opciones={activas.map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
          valor={tarjetaId}
          onCambio={(v) => {
            setTarjetaId(v)
            setCorrimiento(0)
          }}
        />
      </Campo>
      <CampoTexto
        etiqueta="Descripción"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder="Heladera, notebook…"
      />
      <Campo etiqueta="¿En cuántas cuotas?">
        <Chips
          etiquetaAccesible="Cuotas frecuentes"
          opciones={CUOTAS_FRECUENTES.map((n) => ({ valor: n, etiqueta: n }))}
          valor={cuotas}
          onCambio={setCuotas}
        />
        <CampoTexto
          etiqueta="Otra cantidad"
          value={cuotas}
          onChangeText={setCuotas}
          keyboardType="number-pad"
          placeholder="12"
        />
      </Campo>
      <CampoFecha
        etiqueta="Fecha de compra"
        value={fechaCompra}
        onChange={(v) => {
          setFechaCompra(v)
          setCorrimiento(0)
        }}
      />
      {primerPeriodo && (
        <Campo etiqueta="Primer vencimiento">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Pressable
              accessibilityLabel="Un mes antes"
              hitSlop={10}
              onPress={() => setCorrimiento((n) => n - 1)}
            >
              <Ionicons name="remove-circle-outline" size={28} color={c.texto} />
            </Pressable>
            <Texto style={{ flex: 1, textAlign: 'center', fontWeight: '600' }}>
              {mayuscula(formatMonthLabel(primerPeriodo))}
            </Texto>
            <Pressable
              accessibilityLabel="Un mes después"
              hitSlop={10}
              onPress={() => setCorrimiento((n) => n + 1)}
            >
              <Ionicons name="add-circle-outline" size={28} color={c.texto} />
            </Pressable>
          </View>
        </Campo>
      )}
      <SelectorCategoria categoriaId={categoriaId} onCambio={setCategoriaId} />
      <Interruptor
        titulo="Monto variable"
        detalle="Para compras con cuotas que cambian: después ajustás cada una."
        valor={variable}
        onCambio={setVariable}
      />
      {periodos.length > 0 && (
        <Tarjeta>
          <Texto variante="chico" tenue>
            {cantidad} cuotas de {formatCurrency(total / cantidad)}
            {enDolares ? ` (${formatUsd(montoEscrito / cantidad)})` : ''}
          </Texto>
          <Texto variante="chico" tenue>
            De {formatMonthLabel(periodos[0])} a {formatMonthLabel(periodos[periodos.length - 1])}
          </Texto>
        </Tarjeta>
      )}
      {cambiaPlan ? (
        <Texto variante="chico" tenue>
          Al guardar se rehacen las cuotas con estos datos. Se pierden los montos que hayas ajustado
          a mano y el saldo recalculado.
        </Texto>
      ) : null}
    </Formulario>
  )
}
