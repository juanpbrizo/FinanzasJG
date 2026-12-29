import { useState } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Modal from '../../../components/ui/Modal'

/**
 * Modal para crear un nuevo fondo en la plantilla.
 */
export default function CreateFondoModal({ isOpen, onClose, onSubmit, isLoading }) {
  const [formData, setFormData] = useState({
    nombre: '',
    monto_sugerido: '',
    tipo: 'gasto',
  })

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
      await onSubmit(fondo)
      // Solo se limpia si la mutacion fue exitosa, para no perder lo tipeado.
      setFormData({ nombre: '', monto_sugerido: '', tipo: 'gasto' })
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

        <p className="text-xs text-slate-500">
          Para juntar plata creá un frasco en Ahorro. Lo que invertís va en Inversiones y lo que
          debés, en Deudas.
        </p>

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
