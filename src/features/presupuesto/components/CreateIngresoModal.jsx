import { hoyLocal } from '@finanzasjg/core/formatters'
import { useState } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'

export default function CreateIngresoModal({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  initialData = null,
  cabecera = null,
}) {
  const [formData, setFormData] = useState(
    initialData || {
      descripcion: '',
      monto: '',
      es_fijo: false,
      fecha: hoyLocal(),
      cuenta_id: '',
    },
  )
  const { data: cuentas } = useSaldosCuentas()
  // F2: los ingresos van a cuentas en pesos.
  const cuentasPesos = (cuentas ?? []).filter(
    (c) => c.moneda === 'ARS' && (c.activa || c.id === formData.cuenta_id),
  )

  const [error, setError] = useState(null)

  if (!isOpen) return null

  const isEditing = !!initialData

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setError(null)

    // Validaciones
    if (!formData.descripcion?.trim()) {
      setError('La descripción es requerida')
      return
    }
    if (!formData.monto || parseFloat(formData.monto) <= 0) {
      setError('El monto debe ser mayor a $0')
      return
    }
    if (!formData.fecha) {
      setError('La fecha es requerida')
      return
    }

    const ok = await onSubmit({
      ...formData,
      monto: parseFloat(formData.monto),
      cuenta_id: formData.cuenta_id || null,
    })

    // Limpiar formulario solo si se guardó (onSubmit devuelve false si falló)
    if (ok !== false && !isEditing) {
      setFormData({
        descripcion: '',
        monto: '',
        es_fijo: false,
        fecha: hoyLocal(),
        cuenta_id: formData.cuenta_id,
      })
    }
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/40 p-4 z-50">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg">
        <h3 className="text-lg font-semibold text-slate-900">
          {isEditing ? 'Editar Ingreso' : 'Agregar Ingreso'}
        </h3>

        {cabecera && <div className="mt-4">{cabecera}</div>}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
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
            label="Monto ($)"
            placeholder="0.00"
            value={formData.monto}
            onChange={handleChange}
            step="0.01"
            min="0.01"
            required
          />

          <Input
            id="ingreso-fecha"
            name="fecha"
            type="date"
            label="Fecha"
            value={formData.fecha}
            onChange={handleChange}
            required
          />

          {cuentasPesos.length > 0 && (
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
                className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
                value={formData.cuenta_id ?? ''}
                onChange={handleChange}
              >
                <option value="">Sin cuenta</option>
                {cuentasPesos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="es_fijo"
              name="es_fijo"
              checked={formData.es_fijo}
              onChange={handleChange}
              className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <label htmlFor="es_fijo" className="text-sm font-medium text-slate-700">
              Ingreso fijo (clonar en meses futuros)
            </label>
          </div>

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
