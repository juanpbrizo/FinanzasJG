import { hoyLocal } from '@finanzasjg/core/formatters'
import { useState, useMemo } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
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
  isLoading,
  initialData = null,
  defaults = null,
}) {
  const esEdicion = Boolean(initialData)
  const [formData, setFormData] = useState({
    monto: initialData?.monto ?? '',
    descripcion: initialData?.descripcion ?? '',
    fecha_transaccion: initialData?.fecha_transaccion ?? hoyLocal(),
    fondo_id: initialData?.fondo_id ?? defaults?.fondo_id ?? '',
    categoria_mensual_id: initialData?.categoria_mensual_id ?? defaults?.categoria_mensual_id ?? '',
    medio_pago: initialData?.medio_pago ?? defaults?.medio_pago ?? 'efectivo',
    tarjeta_id: initialData?.tarjeta_id ?? '',
  })
  const { data: tarjetas } = useTarjetas()
  const tarjetasActivas = (tarjetas ?? []).filter((t) => t.activa)

  // Categorías filtradas según fondo seleccionado
  const categoriasFiltradas = useMemo(() => {
    if (!formData.fondo_id || !fondos) return []
    const fondo = fondos.find((f) => f.id === formData.fondo_id)
    return fondo?.categorias_mensuales ?? []
  }, [formData.fondo_id, fondos])

  if (!isOpen) return null

  const handleChange = (e) => {
    const { name, value } = e.target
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
    const guardado = await onSubmit({
      monto: parseFloat(formData.monto),
      descripcion: formData.descripcion,
      fecha_transaccion: formData.fecha_transaccion,
      categoria_mensual_id: formData.categoria_mensual_id,
      medio_pago: formData.medio_pago,
      tarjeta_id: formData.medio_pago === 'credito' ? formData.tarjeta_id || null : null,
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
      })
    }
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <Input
            name="monto"
            id="gasto-monto"
            type="number"
            inputMode="decimal"
            label="Monto"
            placeholder="0,00"
            value={formData.monto}
            onChange={handleChange}
            step="0.01"
            min="0"
            autoFocus={!esEdicion}
            required
          />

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
          </div>

          <div>
            <label htmlFor="categoria" className="mb-1.5 block text-sm font-medium text-slate-700">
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
                {!formData.fondo_id ? 'Selecciona primero un fondo' : 'Selecciona una categoría'}
              </option>
              {categoriasFiltradas?.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nombre}
                </option>
              ))}
            </select>
          </div>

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
              Para compras en cuotas usá Tarjetas › Nueva compra en cuotas.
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
