import { useState } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Modal from '../../../components/ui/Modal'
import CamposDeuda from '../../deudas/components/CamposDeuda'

/**
 * Modal para crear un nuevo fondo en la plantilla.
 */
export default function CreateFondoModal({ isOpen, onClose, onSubmit, isLoading }) {
  const [formData, setFormData] = useState({
    nombre: '',
    monto_sugerido: '',
    tipo: 'gasto',
  })
  const [debe, setDebe] = useState({ moneda: 'ARS', monto: '' })

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      const fondo = {
        ...formData,
        // parseFloat('') es NaN y se serializa como null, lo que viola el
        // not null de monto_sugerido. Se normaliza a 0.
        monto_sugerido: Number.parseFloat(formData.monto_sugerido) || 0,
      }
      await onSubmit(
        fondo,
        fondo.tipo === 'deuda' ? { moneda: debe.moneda, monto: Number(debe.monto) } : null,
      )
      // Solo se limpia si la mutacion fue exitosa, para no perder lo tipeado.
      setFormData({ nombre: '', monto_sugerido: '', tipo: 'gasto' })
      setDebe({ moneda: 'ARS', monto: '' })
    } catch {
      // El error ya se muestra via toast en ConfiguracionPage.
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Crear Fondo">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="fondo-nombre"
          name="nombre"
          label="Nombre del Fondo"
          placeholder="Ej: Hogar, Ocio, etc"
          value={formData.nombre}
          onChange={handleChange}
          required
          autoFocus
        />

        <Input
          id="fondo-monto-sugerido"
          name="monto_sugerido"
          type="number"
          label="Monto Sugerido ($)"
          placeholder="0.00"
          value={formData.monto_sugerido}
          onChange={handleChange}
          step="0.01"
          min="0"
        />

        <div>
          <label htmlFor="tipo" className="mb-1.5 block text-sm font-medium text-slate-900">
            Tipo
          </label>
          <select
            id="tipo"
            name="tipo"
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            value={formData.tipo}
            onChange={handleChange}
          >
            <option value="gasto">Gasto</option>
            <option value="inversion">Inversión</option>
            <option value="deuda">Deuda</option>
          </select>
          <p className="mt-1 text-xs text-slate-500">
            Para juntar plata para algo, creá un frasco en Ahorro.
          </p>
        </div>

        {formData.tipo === 'deuda' && (
          <>
            <CamposDeuda valor={debe} onChange={setDebe} prefijo="fondo" />
            <p className="text-xs text-slate-500">
              El monto sugerido es lo que separás cada mes. La deuda baja cuando la pagás.
            </p>
          </>
        )}

        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
            className="w-full"
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? 'Creando...' : 'Crear Fondo'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
