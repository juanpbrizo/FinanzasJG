import { useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { fondosParaPasarPlata } from '@finanzasjg/core/deudas/calcular'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { useTransferirFondos } from '@finanzasjg/core/presupuesto/hooks'
import {
  SIN_ASIGNAR,
  errorAlMover,
  faltanteDelFondo,
  origenesDePlata,
} from '@finanzasjg/core/presupuesto/moverPlata'
import Button from '../../../components/ui/Button'
import Modal from '../../../components/ui/Modal'
import Input from '../../../components/ui/Input'

const CLASE_SELECT =
  'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent'
const CLASE_LABEL = 'block text-sm font-medium text-gray-700 mb-2'

/**
 * Pasa plata a un fondo, desde el dinero sin asignar o desde otro fondo.
 * Se monta al abrirse: `destinoInicial` deja elegido el fondo y, si está pasado,
 * propone el monto que le falta.
 */
export default function TransferenciaFondosModal({
  onClose,
  periodoId,
  resumen,
  fondos,
  destinoInicial = '',
  onSuccess,
}) {
  const { data: deudas } = useDeudas()
  const origenes = origenesDePlata(resumen, fondos)
  const faltante = faltanteDelFondo(fondos?.find((f) => f.id === destinoInicial))
  const [origenId, setOrigenId] = useState(origenes[0].disponible > 0 ? SIN_ASIGNAR : '')
  const [destinoId, setDestinoId] = useState(destinoInicial)
  const [monto, setMonto] = useState(faltante > 0 ? String(faltante) : '')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState(null)

  const transferir = useTransferirFondos()

  const handleSubmit = async (e) => {
    e.preventDefault()
    const valor = parseFloat(monto)
    const problema = errorAlMover(origenes, { origenId, destinoId, monto: valor })
    setError(problema)
    if (problema) return

    try {
      await transferir.mutateAsync({
        periodo_id: periodoId,
        origen_id: origenId,
        destino_id: destinoId,
        monto: valor,
        motivo: motivo.trim() || undefined,
      })
      onSuccess?.()
    } catch (error) {
      console.error('Error al transferir:', error)
      setError(error?.message ?? 'No se pudo transferir')
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Pasar plata a un fondo">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className={CLASE_LABEL} htmlFor="transferencia-fondo-origen">
            Desde
          </label>
          <select
            id="transferencia-fondo-origen"
            value={origenId}
            onChange={(e) => setOrigenId(e.target.value)}
            className={CLASE_SELECT}
          >
            <option value="">Seleccionar...</option>
            {origenes.map((o) => (
              <option key={o.id} value={o.id} disabled={o.disponible <= 0}>
                {o.nombre} (hay {formatCurrency(o.disponible)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-center">
          <ArrowDown className="w-5 h-5 text-gray-400" />
        </div>

        <div>
          <label className={CLASE_LABEL} htmlFor="transferencia-fondo-destino">
            Hacia
          </label>
          <select
            id="transferencia-fondo-destino"
            value={destinoId}
            onChange={(e) => setDestinoId(e.target.value)}
            className={CLASE_SELECT}
          >
            <option value="">Seleccionar...</option>
            {fondosParaPasarPlata(fondos, deudas).map((f) => {
              const falta = faltanteDelFondo(f)
              return (
                <option key={f.id} value={f.id}>
                  {f.nombre}
                  {falta > 0 ? ` (pasado por ${formatCurrency(falta)})` : ''}
                </option>
              )
            })}
          </select>
        </div>

        <div>
          <label className={CLASE_LABEL} htmlFor="transferencia-monto">
            Monto
          </label>
          <Input
            id="transferencia-monto"
            type="number"
            min="0.01"
            step="0.01"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="Ej: 50000"
            className="w-full"
          />
        </div>

        <div>
          <label className={CLASE_LABEL} htmlFor="transferencia-motivo-opcional">
            Motivo (opcional)
          </label>
          <Input
            id="transferencia-motivo-opcional"
            type="text"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej: Me pasé con el súper"
            className="w-full"
          />
        </div>

        {error && (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex gap-2 justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={transferir.isPending}
            isLoading={transferir.isPending}
          >
            Pasar plata
          </Button>
        </div>
      </form>
    </Modal>
  )
}
