import { formatCurrency, hoyLocal } from '@finanzasjg/core/formatters'
import { filaIngreso } from '@finanzasjg/core/ingresos/api'
import { useHayMesesDespues } from '@finanzasjg/core/ingresos/hooks'
import { aPesos, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { useState } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'

const VACIO = {
  descripcion: '',
  monto: '',
  moneda: 'ARS',
  cotizacion: '',
  tipo_cotizacion: 'mep',
  es_fijo: false,
  cuenta_id: '',
}

const CLASE_SELECT =
  'block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900'

function Opciones({ etiqueta, opciones, valor, onCambio }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="flex gap-2">
      {opciones.map(([v, texto]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={valor === v}
          onClick={() => onCambio(v)}
          className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${
            valor === v
              ? 'bg-slate-900 text-white ring-slate-900'
              : 'bg-white text-slate-700 ring-slate-300'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}

/**
 * Cargar o editar un ingreso. `onSubmit` recibe la fila lista para guardar y si
 * el cambio también vale para los meses siguientes ya armados.
 */
export default function CreateIngresoModal({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  initialData = null,
  periodo,
  cabecera = null,
}) {
  const [formData, setFormData] = useState(() => initialData || { ...VACIO, fecha: hoyLocal() })
  const [siguientes, setSiguientes] = useState(true)
  const { data: cotizaciones } = useCotizaciones()
  const hayMesesDespues = useHayMesesDespues(periodo)
  const { data: cuentas } = useSaldosCuentas()
  const usd = formData.moneda === 'USD'
  // Una cuenta en dólares solo recibe ingresos en dólares.
  const cuentasPosibles = (cuentas ?? []).filter(
    (c) => (usd || c.moneda === 'ARS') && (c.activa || c.id === formData.cuenta_id),
  )
  const enPesos =
    usd && Number(formData.monto) > 0 && Number(formData.cotizacion) > 0
      ? aPesos(Number(formData.monto), Number(formData.cotizacion))
      : null

  const [error, setError] = useState(null)

  if (!isOpen) return null

  const isEditing = !!initialData
  const preguntarSiguientes =
    isEditing && initialData.es_fijo && formData.es_fijo && hayMesesDespues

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
    const cuenta = cuentas?.find((c) => c.id === formData.cuenta_id)
    setFormData((prev) => ({
      ...prev,
      moneda,
      cuenta_id: moneda === 'ARS' && cuenta?.moneda === 'USD' ? '' : prev.cuenta_id,
    }))
    if (moneda === 'USD' && !formData.cotizacion) elegirCotizacion(formData.tipo_cotizacion)
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setError(null)

    let fila
    try {
      fila = filaIngreso({
        ...formData,
        monto: Number(formData.monto),
        cotizacion: Number(formData.cotizacion),
      })
    } catch (e) {
      setError(e.message)
      return
    }

    const ok = await onSubmit(fila, preguntarSiguientes && siguientes)

    // Limpiar formulario solo si se guardó (onSubmit devuelve false si falló)
    if (ok !== false && !isEditing) {
      setFormData({ ...VACIO, fecha: hoyLocal(), cuenta_id: formData.cuenta_id })
    }
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/40 p-4 z-50">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold text-slate-900">
          {isEditing ? 'Editar Ingreso' : 'Agregar Ingreso'}
        </h3>

        {cabecera && <div className="mt-4">{cabecera}</div>}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <Opciones
            etiqueta="Tipo de ingreso"
            opciones={[
              [true, 'Fijo (salario)'],
              [false, 'Variable (extra)'],
            ]}
            valor={formData.es_fijo}
            onCambio={(es_fijo) => setFormData((prev) => ({ ...prev, es_fijo }))}
          />
          <p className="text-xs text-slate-500">
            {formData.es_fijo
              ? 'Se copia solo al armar cada mes y forma parte de la evolución de tu salario.'
              : 'Solo entra en este mes. El aguinaldo y los bonos van acá.'}
          </p>

          <Opciones
            etiqueta="Moneda"
            opciones={[
              ['ARS', 'Pesos'],
              ['USD', 'Dólares'],
            ]}
            valor={formData.moneda}
            onCambio={elegirMoneda}
          />

          <Input
            id="ingreso-descripcion"
            name="descripcion"
            label="Descripción"
            placeholder="Ej: Salario, Bono, Freelance"
            value={formData.descripcion}
            onChange={handleChange}
            required
          />

          <Input
            id="ingreso-monto"
            name="monto"
            type="number"
            label={usd ? 'Monto en dólares' : 'Monto ($)'}
            placeholder="0.00"
            value={formData.monto}
            onChange={handleChange}
            step="0.01"
            min="0.01"
            required
          />

          {usd && (
            <div className="space-y-2 rounded-md bg-slate-50 p-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ingreso-tipo-cotizacion"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Dólar
                  </label>
                  <select
                    id="ingreso-tipo-cotizacion"
                    className={CLASE_SELECT}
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
                  id="ingreso-cotizacion"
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
                {enPesos !== null
                  ? `Suma ${formatCurrency(enPesos)} a la plata del mes.`
                  : 'Cargá el monto y la cotización para ver cuánto es en pesos.'}
              </p>
            </div>
          )}

          <Input
            id="ingreso-fecha"
            name="fecha"
            type="date"
            label="Fecha"
            value={formData.fecha}
            onChange={handleChange}
            required
          />

          {cuentasPosibles.length > 0 && (
            <div>
              <label
                htmlFor="ingreso-cuenta"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Cuenta donde entra
              </label>
              <select
                id="ingreso-cuenta"
                name="cuenta_id"
                className={CLASE_SELECT}
                value={formData.cuenta_id ?? ''}
                onChange={handleChange}
              >
                <option value="">Sin cuenta</option>
                {cuentasPosibles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.moneda === 'USD' ? `${c.nombre} (USD)` : c.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {preguntarSiguientes && (
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={siguientes}
                onChange={(e) => setSiguientes(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              Cambiarlo también en los meses siguientes ya armados
            </label>
          )}

          {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

          <div className="flex gap-3 justify-end pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Guardando...' : isEditing ? 'Actualizar Ingreso' : 'Guardar Ingreso'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
