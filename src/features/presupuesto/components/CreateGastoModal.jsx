import { hoyLocal } from '@finanzasjg/core/formatters'
import { useState, useMemo } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { aPesos, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { deudaDelFondo } from '@finanzasjg/core/deudas/calcular'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { buscarRegla, categoriaDelMes, patronSugerido } from '@finanzasjg/core/reglas/aplicar'
import { useGuardarRegla, useReglas } from '@finanzasjg/core/reglas/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDelMes } from '@finanzasjg/core/tags/tags'
import SelectorTag from '../../../components/SelectorTag'
import { guardarUltimoGasto } from '../../../lib/preferencias'

/**
 * Modal de alta y edicion de gastos.
 * En modo edicion recibe `initialData`; como el estado se inicializa al montar,
 * quien lo use debe pasarle un `key` distinto por gasto para que precargue.
 */
export default function CreateGastoModal({
  isOpen,
  onClose,
  onSubmit,
  fondos,
  periodoId,
  isLoading,
  initialData = null,
  defaults = null,
  cabecera = null,
}) {
  const esEdicion = Boolean(initialData)
  const sinFondos = useSinFondos()
  const enDolares = initialData?.moneda === 'USD'
  const [formData, setFormData] = useState({
    monto: (enDolares ? initialData?.monto_original : initialData?.monto) ?? '',
    moneda: enDolares ? 'USD' : 'ARS',
    cotizacion: enDolares ? String(initialData?.cotizacion ?? '') : '',
    tipo_cotizacion: enDolares ? (initialData?.tipo_cotizacion ?? 'manual') : 'oficial',
    descripcion: initialData?.descripcion ?? '',
    fecha_transaccion: initialData?.fecha_transaccion ?? hoyLocal(),
    fondo_id: initialData?.fondo_id ?? defaults?.fondo_id ?? '',
    categoria_mensual_id: initialData?.categoria_mensual_id ?? defaults?.categoria_mensual_id ?? '',
    medio_pago: initialData?.medio_pago ?? defaults?.medio_pago ?? 'efectivo',
    tarjeta_id: initialData?.tarjeta_id ?? '',
    cuenta_id: initialData ? (initialData.cuenta_id ?? '') : (defaults?.cuenta_id ?? ''),
  })
  const { data: tarjetas } = useTarjetas()
  const tarjetasActivas = (tarjetas ?? []).filter((t) => t.activa)
  const { data: cotizaciones } = useCotizaciones()
  // F5: reglas de categoria por descripcion.
  const { data: reglas } = useReglas()
  const guardarRegla = useGuardarRegla()
  const [categoriaManual, setCategoriaManual] = useState(esEdicion)
  const [reglaAplicada, setReglaAplicada] = useState(null)
  const [recordar, setRecordar] = useState(false)
  const { data: deudas } = useDeudas()
  const { data: cuentas } = useSaldosCuentas()
  // Una cuenta en dolares solo acepta gastos en dolares.
  const cuentasPosibles = (cuentas ?? []).filter(
    (c) =>
      (c.activa || c.id === formData.cuenta_id) &&
      (formData.moneda === 'USD' || c.moneda === 'ARS'),
  )
  const montoEnPesos =
    formData.moneda === 'USD' && Number(formData.monto) > 0 && Number(formData.cotizacion) > 0
      ? aPesos(Number(formData.monto), Number(formData.cotizacion))
      : null

  /** F1: al elegir un tipo de cotizacion se propone su valor guardado. */
  const elegirCotizacion = (tipo) =>
    setFormData((prev) => ({
      ...prev,
      tipo_cotizacion: tipo,
      cotizacion:
        tipo === 'manual'
          ? prev.cotizacion
          : String(cotizaciones?.[tipo]?.valor ?? prev.cotizacion),
    }))

  const elegirMoneda = (moneda) => {
    setFormData((prev) => ({ ...prev, moneda }))
    if (moneda === 'USD' && !formData.cotizacion) {
      elegirCotizacion(formData.medio_pago === 'credito' ? 'tarjeta' : 'oficial')
    }
  }

  // Categorías filtradas según fondo seleccionado
  const categoriasFiltradas = useMemo(() => {
    if (!formData.fondo_id || !fondos) return []
    const fondo = fondos.find((f) => f.id === formData.fondo_id)
    return fondo?.categorias_mensuales ?? []
  }, [formData.fondo_id, fondos])

  const deudaElegida = deudaDelFondo(
    fondos?.find((f) => f.id === formData.fondo_id),
    deudas,
  )

  const categoriaElegida = categoriasFiltradas.find((c) => c.id === formData.categoria_mensual_id)
  const puedeRecordar =
    !esEdicion &&
    !reglaAplicada &&
    Boolean(categoriaElegida?.plantilla_id) &&
    patronSugerido(formData.descripcion).length >= 2

  if (!isOpen) return null

  const handleChange = (e) => {
    const { name, value } = e.target
    if (name === 'descripcion' && !categoriaManual) {
      const regla = buscarRegla(value, reglas ?? [])
      const destino = regla ? categoriaDelMes(fondos, regla.categoria_plantilla_id) : null
      setReglaAplicada(destino ? regla : null)
      if (destino) {
        setFormData((prev) => ({ ...prev, descripcion: value, ...destino }))
        return
      }
    }
    if (name === 'fondo_id' || name === 'categoria_mensual_id') {
      setCategoriaManual(true)
      setReglaAplicada(null)
    }
    if (name === 'fondo_id') {
      // Al cambiar fondo, limpiar categoría
      setFormData((prev) => ({
        ...prev,
        fondo_id: value,
        categoria_mensual_id: '',
      }))
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }))
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const usd = formData.moneda === 'USD'
    const guardado = await onSubmit({
      monto: usd ? montoEnPesos : parseFloat(formData.monto),
      moneda: formData.moneda,
      monto_original: usd ? parseFloat(formData.monto) : null,
      cotizacion: usd ? parseFloat(formData.cotizacion) : null,
      tipo_cotizacion: usd ? formData.tipo_cotizacion : null,
      descripcion: formData.descripcion,
      fecha_transaccion: formData.fecha_transaccion,
      categoria_mensual_id: formData.categoria_mensual_id,
      medio_pago: formData.medio_pago,
      tarjeta_id: formData.medio_pago === 'credito' ? formData.tarjeta_id || null : null,
      cuenta_id:
        formData.medio_pago !== 'credito' &&
        cuentasPosibles.some((c) => c.id === formData.cuenta_id)
          ? formData.cuenta_id
          : null,
    })
    // Si el guardado falla se conservan los datos para reintentar.
    if (guardado === false || esEdicion) return
    // Se recuerda donde se cargo para proponerlo la proxima vez.
    const fondo = fondos?.find((f) => f.id === formData.fondo_id)
    const categoria = fondo?.categorias_mensuales?.find(
      (c) => c.id === formData.categoria_mensual_id,
    )
    if (fondo && categoria) {
      guardarUltimoGasto({
        fondoNombre: fondo.nombre,
        categoriaNombre: categoria.nombre,
        medioPago: formData.medio_pago,
        cuentaId: formData.cuenta_id || null,
      })
      if (recordar && puedeRecordar) {
        guardarRegla.mutate({
          patron: patronSugerido(formData.descripcion),
          categoriaPlantillaId: categoria.plantilla_id,
        })
      }
    }
    setRecordar(false)
    setReglaAplicada(null)
    setCategoriaManual(false)
    // Se limpian monto y descripcion pero se mantiene donde se cargo,
    // asi cargar varios gastos seguidos del mismo lugar es mas rapido.
    setFormData((prev) => ({
      ...prev,
      monto: '',
      descripcion: '',
      fecha_transaccion: hoyLocal(),
    }))
  }

  return (
    <div className="fixed inset-0 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 z-50">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-lg bg-white p-4 sm:p-6 shadow-lg max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold text-slate-900">
          {esEdicion ? 'Editar Gasto' : 'Registrar Gasto'}
        </h3>

        {cabecera && <div className="mt-4">{cabecera}</div>}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div role="radiogroup" aria-label="Moneda" className="flex gap-2">
            {[
              ['ARS', 'Pesos'],
              ['USD', 'Dólares'],
            ].map(([valor, texto]) => (
              <button
                key={valor}
                type="button"
                role="radio"
                aria-checked={formData.moneda === valor}
                onClick={() => elegirMoneda(valor)}
                className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${
                  formData.moneda === valor
                    ? 'bg-slate-900 text-white ring-slate-900'
                    : 'bg-white text-slate-700 ring-slate-300'
                }`}
              >
                {texto}
              </button>
            ))}
          </div>

          <Input
            name="monto"
            id="gasto-monto"
            type="number"
            inputMode="decimal"
            label={formData.moneda === 'USD' ? 'Monto en dólares' : 'Monto'}
            placeholder="0,00"
            value={formData.monto}
            onChange={handleChange}
            step="0.01"
            min="0"
            autoFocus={!esEdicion}
            required
          />

          {formData.moneda === 'USD' && (
            <div className="space-y-2 rounded-md bg-slate-50 p-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="gasto-tipo-cotizacion"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Dólar
                  </label>
                  <select
                    id="gasto-tipo-cotizacion"
                    className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
                    value={formData.tipo_cotizacion}
                    onChange={(e) => elegirCotizacion(e.target.value)}
                  >
                    {Object.entries(NOMBRE_COTIZACION).map(([tipo, nombre]) => (
                      <option key={tipo} value={tipo}>
                        {nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  id="gasto-cotizacion"
                  name="cotizacion"
                  type="number"
                  inputMode="decimal"
                  label="Cotización"
                  value={formData.cotizacion}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      cotizacion: e.target.value,
                      tipo_cotizacion: 'manual',
                    }))
                  }
                  step="0.01"
                  min="0"
                  required
                />
              </div>
              <p className="text-sm text-slate-600" aria-live="polite">
                {montoEnPesos != null
                  ? `Se registran ${formatCurrency(montoEnPesos)} en el presupuesto.`
                  : 'Cargá el monto y la cotización para ver cuánto es en pesos.'}
              </p>
            </div>
          )}

          <Input
            id="gasto-descripcion"
            name="descripcion"
            label="Descripción"
            placeholder="Ej: Compra en supermercado"
            value={formData.descripcion}
            onChange={handleChange}
            required
          />

          <Input
            id="gasto-fecha"
            name="fecha_transaccion"
            type="date"
            label="Fecha"
            value={formData.fecha_transaccion}
            onChange={handleChange}
            required
          />

          {sinFondos ? (
            <SelectorTag
              id="gasto-tag"
              tags={tagsDelMes(fondos, initialData?.categoria_mensual_id)}
              value={formData.categoria_mensual_id}
              periodoId={periodoId}
              onChange={(categoriaId, fondoId) => {
                setCategoriaManual(true)
                setReglaAplicada(null)
                setFormData((prev) => ({
                  ...prev,
                  fondo_id: fondoId,
                  categoria_mensual_id: categoriaId,
                }))
              }}
            />
          ) : (
            <>
              <div>
                <label htmlFor="fondo" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Fondo
                </label>
                <select
                  id="fondo"
                  name="fondo_id"
                  className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
                  value={formData.fondo_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Selecciona un fondo</option>
                  {fondos?.map((fondo) => (
                    <option key={fondo.id} value={fondo.id}>
                      {fondo.nombre}
                    </option>
                  ))}
                </select>
                {!esEdicion && deudaElegida?.saldo > 0 && (
                  <p className="mt-1 text-xs text-amber-800">
                    Este gasto no baja lo que debés. Para eso usá «Pago de deuda» en el botón +.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="categoria"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Categoría
                </label>
                <select
                  id="categoria"
                  name="categoria_mensual_id"
                  className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  value={formData.categoria_mensual_id}
                  onChange={handleChange}
                  disabled={!formData.fondo_id}
                  required
                >
                  <option value="">
                    {!formData.fondo_id
                      ? 'Selecciona primero un fondo'
                      : 'Selecciona una categoría'}
                  </option>
                  {categoriasFiltradas?.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {reglaAplicada && (
            <p className="-mt-2 text-xs text-slate-500" aria-live="polite">
              {sinFondos ? 'Tag elegido' : 'Categoría elegida'} por la regla «{reglaAplicada.patron}
              ».
            </p>
          )}
          {puedeRecordar && (
            <label className="-mt-2 flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={recordar}
                onChange={(e) => setRecordar(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Usar siempre {sinFondos ? 'este tag' : 'esta categoría'} para «
              {patronSugerido(formData.descripcion)}»
            </label>
          )}

          <div>
            <label htmlFor="medio" className="mb-1.5 block text-sm font-medium text-slate-700">
              Medio de Pago
            </label>
            <select
              id="medio"
              name="medio_pago"
              className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
              value={formData.medio_pago}
              onChange={handleChange}
            >
              <option value="efectivo">Efectivo</option>
              <option value="debito">Débito</option>
              <option value="transferencia">Transferencia</option>
              <option value="credito">Crédito en un pago</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Para compras en cuotas usá {cabecera ? '«En cuotas», acá arriba' : 'el botón +'}.
            </p>
          </div>

          {formData.medio_pago === 'credito' && (
            <div>
              <label
                htmlFor="gasto-tarjeta"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Tarjeta
              </label>
              <select
                id="gasto-tarjeta"
                name="tarjeta_id"
                className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
                value={formData.tarjeta_id}
                onChange={handleChange}
              >
                <option value="">Sin elegir (no suma al resumen)</option>
                {tarjetasActivas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {formData.medio_pago !== 'credito' && cuentasPosibles.length > 0 && (
            <div>
              <label
                htmlFor="gasto-cuenta"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Cuenta
              </label>
              <select
                id="gasto-cuenta"
                name="cuenta_id"
                className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
                value={formData.cuenta_id}
                onChange={handleChange}
              >
                <option value="">Sin cuenta</option>
                {cuentasPosibles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                    {c.moneda === 'USD' ? ' (USD)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-3 justify-end pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Guardando...' : 'Guardar'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
