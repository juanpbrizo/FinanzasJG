import { hoyLocal } from '@finanzasjg/core/formatters'
import { useState, useMemo } from 'react'
import {
  calcularPrimerPeriodoImpacto,
  generarPeriodosCuotas,
} from '@finanzasjg/core/tarjetas/calcularImpacto'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { aPesos, formatUsd, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import SelectorTag from '../../../components/SelectorTag'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDePlantilla } from '@finanzasjg/core/tags/tags'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'

/** Date -> 'YYYY-MM' para <input type="month">. */
function aMesInput(fecha) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
}

/**
 * CompraCuotasForm: Formulario para registrar compra en N cuotas, o corregirla
 * si llega `compra`.
 * Incluye preview en vivo de la distribución de cuotas.
 */
export default function CompraCuotasForm({
  compra,
  tarjetas,
  fondosPlantilla,
  onSubmit,
  isLoading,
}) {
  const [tarjetaId, setTarjetaId] = useState(compra?.tarjeta_id ?? '')
  const [descripcion, setDescripcion] = useState(compra?.descripcion ?? '')
  const [montoTotal, setMontoTotal] = useState(
    String((compra?.moneda === 'USD' ? compra.monto_original : compra?.monto_total) ?? ''),
  )
  const [moneda, setMoneda] = useState(compra?.moneda === 'USD' ? 'USD' : 'ARS')
  const [cotizacion, setCotizacion] = useState(String(compra?.cotizacion ?? ''))
  const [tipoCotizacion, setTipoCotizacion] = useState(compra?.tipo_cotizacion ?? 'tarjeta')
  const { data: cotizaciones } = useCotizaciones()
  const [cantidadCuotas, setCantidadCuotas] = useState(String(compra?.cantidad_cuotas ?? ''))
  const [fechaCompra, setFechaCompra] = useState(compra?.fecha_compra ?? hoyLocal())
  const [primerVencimiento, setPrimerVencimiento] = useState(
    compra?.primer_periodo_impacto?.slice(0, 7) ?? '',
  )
  const [fondoId, setFondoId] = useState(
    fondosPlantilla?.find((f) =>
      f.categorias_plantilla?.some((c) => c.id === compra?.categoria_plantilla_id),
    )?.id ?? '',
  )
  const [categoriaId, setCategoriaId] = useState(
    fondoId ? (compra?.categoria_plantilla_id ?? '') : '',
  )
  const [esMontVariable, setEsMontVariable] = useState(compra?.es_monto_variable ?? false)
  const [error, setError] = useState('')
  const sinFondos = useSinFondos()

  const tarjetaSeleccionada = tarjetas?.find((t) => t.id === tarjetaId)
  const cantidadCuotasNum = parseInt(cantidadCuotas, 10) || 0
  const enDolares = moneda === 'USD'
  const montoEscrito = parseFloat(montoTotal) || 0
  const cotizacionNum = parseFloat(cotizacion) || 0
  // Las cuotas y el presupuesto van siempre en pesos.
  const montoTotalNum = enDolares ? aPesos(montoEscrito, cotizacionNum) : montoEscrito

  const elegirCotizacion = (tipo) => {
    setTipoCotizacion(tipo)
    const valor = tipo === 'manual' ? undefined : cotizaciones?.[tipo]?.valor
    if (valor) setCotizacion(String(valor))
  }

  const elegirMoneda = (valor) => {
    setMoneda(valor)
    if (valor === 'USD' && !cotizacion) elegirCotizacion('tarjeta')
  }

  // Categorías filtradas según fondo seleccionado
  const categoriasFiltradas = useMemo(() => {
    if (!fondoId || !fondosPlantilla) return []
    const fondo = fondosPlantilla.find((f) => f.id === fondoId)
    return fondo?.categorias_plantilla ?? []
  }, [fondoId, fondosPlantilla])

  // Vencimiento sugerido (Regla R2 + mes_impacto_offset de la tarjeta).
  let vencimientoSugerido = ''
  if (tarjetaSeleccionada && fechaCompra) {
    try {
      vencimientoSugerido = aMesInput(
        calcularPrimerPeriodoImpacto(
          fechaCompra,
          tarjetaSeleccionada.dia_cierre,
          tarjetaSeleccionada.mes_impacto_offset,
        ),
      )
    } catch (err) {
      console.error('Error al calcular impacto:', err)
    }
  }

  // El usuario puede adelantar/atrasar el primer vencimiento manualmente.
  const vencimientoEfectivo = primerVencimiento || vencimientoSugerido
  const primerPeriodo = vencimientoEfectivo
    ? new Date(
        Number(vencimientoEfectivo.slice(0, 4)),
        Number(vencimientoEfectivo.slice(5, 7)) - 1,
        1,
      )
    : null
  const montoPorCuota = cantidadCuotasNum > 0 ? montoTotalNum / cantidadCuotasNum : 0
  const periodosPreview =
    primerPeriodo && cantidadCuotasNum > 0 && montoTotalNum > 0
      ? generarPeriodosCuotas(primerPeriodo, cantidadCuotasNum)
      : []

  const cambiaPlan =
    compra &&
    (montoTotalNum !== Number(compra.monto_total) ||
      cantidadCuotasNum !== compra.cantidad_cuotas ||
      vencimientoEfectivo !== compra.primer_periodo_impacto.slice(0, 7))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!tarjetaId) {
      setError('Seleccioná una tarjeta para registrar la compra')
      return
    }

    if (!descripcion.trim() || !montoTotal || !cantidadCuotas || !fechaCompra) {
      setError('Todos los campos son obligatorios')
      return
    }

    if (!vencimientoEfectivo) {
      setError('Indicá el mes del primer vencimiento')
      return
    }

    // La RPC imputa cada cuota a una categoría del presupuesto: es obligatoria.
    if (!categoriaId) {
      setError(
        sinFondos
          ? 'Elegí un tag'
          : fondosPlantilla && fondosPlantilla.length > 0
            ? 'Debes seleccionar un fondo y una categoría'
            : 'No hay fondos en tu plantilla. Creá al menos uno en Configuración antes de registrar compras en cuotas.',
      )
      return
    }

    if (enDolares && cotizacionNum <= 0) {
      setError('Cargá la cotización del dólar')
      return
    }

    if (parseFloat(montoTotal) <= 0 || parseInt(cantidadCuotas, 10) < 1) {
      setError('Monto y cantidad de cuotas inválidos')
      return
    }

    try {
      await onSubmit({
        tarjeta_id: tarjetaId,
        descripcion: descripcion.trim(),
        monto_total: montoTotalNum,
        cantidad_cuotas: parseInt(cantidadCuotas, 10),
        fecha_compra: fechaCompra,
        primer_periodo_impacto: `${vencimientoEfectivo}-01`,
        categoria_plantilla_id: categoriaId,
        es_monto_variable: esMontVariable,
        moneda,
        monto_original: enDolares ? montoEscrito : null,
        cotizacion: enDolares ? cotizacionNum : null,
        tipo_cotizacion: enDolares ? tipoCotizacion : null,
      })

      if (compra) return

      // Limpia el formulario
      setTarjetaId('')
      setDescripcion('')
      setMontoTotal('')
      setMoneda('ARS')
      setCotizacion('')
      setTipoCotizacion('tarjeta')
      setCantidadCuotas('')
      setFechaCompra(hoyLocal())
      setPrimerVencimiento('')
      setFondoId('')
      setCategoriaId('')
      setEsMontVariable(false)
    } catch (err) {
      console.error('Error al registrar compra:', {
        message: err?.message,
        details: err?.details,
        hint: err?.hint,
        code: err?.code,
      })
      setError(err?.message || 'Error al registrar la compra')
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6"
    >
      <div>
        <label className="block text-sm font-medium text-slate-900" htmlFor="compra-tarjeta">
          Tarjeta
        </label>
        <select
          id="compra-tarjeta"
          value={tarjetaId}
          onChange={(e) => setTarjetaId(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 placeholder-slate-500 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        >
          <option value="">Selecciona una tarjeta</option>
          {tarjetas?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-900" htmlFor="compra-descripcion">
          Descripción
        </label>
        <Input
          id="compra-descripcion"
          type="text"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Ej: Heladera"
        />
      </div>

      <div role="radiogroup" aria-label="Moneda" className="flex gap-2">
        {[
          ['ARS', 'Pesos'],
          ['USD', 'Dólares'],
        ].map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={moneda === valor}
            onClick={() => elegirMoneda(valor)}
            className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${
              moneda === valor
                ? 'bg-slate-900 text-white ring-slate-900'
                : 'bg-white text-slate-700 ring-slate-300'
            }`}
          >
            {texto}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-900" htmlFor="compra-monto-total">
            {enDolares ? 'Monto total (USD)' : 'Monto total ($)'}
          </label>
          <Input
            id="compra-monto-total"
            type="number"
            value={montoTotal}
            onChange={(e) => setMontoTotal(e.target.value)}
            placeholder={enDolares ? '500' : '120000'}
            step="0.01"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-900"
            htmlFor="compra-cantidad-de-cuotas"
          >
            Cantidad de cuotas
          </label>
          <Input
            id="compra-cantidad-de-cuotas"
            type="number"
            value={cantidadCuotas}
            onChange={(e) => setCantidadCuotas(e.target.value)}
            placeholder="12"
            min="1"
          />
        </div>
      </div>

      {enDolares && (
        <div className="space-y-2 rounded-md bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                className="block text-sm font-medium text-slate-900"
                htmlFor="compra-tipo-cotizacion"
              >
                Dólar
              </label>
              <select
                id="compra-tipo-cotizacion"
                value={tipoCotizacion}
                onChange={(e) => elegirCotizacion(e.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              >
                {Object.entries(NOMBRE_COTIZACION).map(([tipo, nombre]) => (
                  <option key={tipo} value={tipo}>
                    {nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                className="block text-sm font-medium text-slate-900"
                htmlFor="compra-cotizacion"
              >
                Cotización
              </label>
              <Input
                id="compra-cotizacion"
                type="number"
                value={cotizacion}
                onChange={(e) => {
                  setCotizacion(e.target.value)
                  setTipoCotizacion('manual')
                }}
                step="0.01"
                min="0"
              />
            </div>
          </div>
          <p className="text-sm text-slate-600" aria-live="polite">
            {montoTotalNum > 0
              ? `Son ${formatCurrency(montoTotalNum)}. Todas las cuotas se calculan con esta cotización.`
              : 'Cargá el monto y la cotización para ver cuánto es en pesos.'}
          </p>
        </div>
      )}

      <div>
        <label
          className="block text-sm font-medium text-slate-900"
          htmlFor="compra-fecha-de-compra"
        >
          Fecha de compra
        </label>
        <Input
          id="compra-fecha-de-compra"
          type="date"
          value={fechaCompra}
          onChange={(e) => setFechaCompra(e.target.value)}
        />
      </div>

      <div>
        <label
          className="block text-sm font-medium text-slate-900"
          htmlFor="compra-mes-del-primer-vencimiento"
        >
          Mes del primer vencimiento
        </label>
        <Input
          id="compra-mes-del-primer-vencimiento"
          type="month"
          value={vencimientoEfectivo}
          onChange={(e) => setPrimerVencimiento(e.target.value)}
        />
        <p className="mt-1 text-xs text-slate-600">
          {vencimientoSugerido
            ? `Sugerido según el cierre de la tarjeta: ${formatMonthLabel(`${vencimientoSugerido}-01`)}. Las cuotas no impactan el presupuesto hasta ese mes.`
            : 'Elegí primero la tarjeta y la fecha de compra para calcular el vencimiento sugerido.'}
        </p>
      </div>

      {sinFondos && (
        <SelectorTag
          id="compra-tag"
          tags={tagsDePlantilla(fondosPlantilla, compra?.categoria_plantilla_id)}
          value={categoriaId}
          onChange={setCategoriaId}
        />
      )}

      {!sinFondos && fondosPlantilla && fondosPlantilla.length > 0 && (
        <>
          <div>
            <label className="block text-sm font-medium text-slate-900" htmlFor="compra-fondo">
              Fondo
            </label>
            <select
              id="compra-fondo"
              value={fondoId}
              onChange={(e) => {
                setFondoId(e.target.value)
                setCategoriaId('')
              }}
              className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 placeholder-slate-500 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="">Selecciona un fondo</option>
              {fondosPlantilla.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-900" htmlFor="compra-categoria">
              Categoría
            </label>
            <select
              id="compra-categoria"
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              disabled={!fondoId}
              className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 placeholder-slate-500 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="">
                {!fondoId ? 'Selecciona primero un fondo' : 'Selecciona una categoría'}
              </option>
              {categoriasFiltradas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      <div className="flex items-center gap-3 py-1">
        <input
          type="checkbox"
          id="esMontVariable"
          checked={esMontVariable}
          onChange={(e) => setEsMontVariable(e.target.checked)}
          className="h-5 w-5 rounded border-slate-300"
        />
        <label htmlFor="esMontVariable" className="text-sm text-slate-700">
          Cuotas variables / ajustables por inflación
        </label>
      </div>

      {/* Preview en vivo */}
      {periodosPreview.length > 0 && (
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="mb-2 text-sm font-medium text-slate-900">
            Preview: {cantidadCuotasNum} cuotas de {formatCurrency(montoPorCuota)}
            {enDolares && ` (${formatUsd(montoEscrito / cantidadCuotasNum)})`} desde{' '}
            {formatMonthLabel(primerPeriodo)}
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
            {periodosPreview.map((periodo, i) => (
              <div key={i} className="flex justify-between">
                <span>Cuota {i + 1}:</span>
                <span>{formatMonthLabel(periodo)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {cambiaPlan && (
        <p className="text-xs text-slate-600">
          Al guardar se rehacen las cuotas con estos datos. Se pierden los montos que hayas ajustado
          a mano y el saldo recalculado.
        </p>
      )}

      {error && <div className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>}

      <Button type="submit" disabled={isLoading} className="w-full">
        {isLoading ? 'Guardando...' : compra ? 'Guardar cambios' : 'Registrar compra en cuotas'}
      </Button>
    </form>
  )
}
