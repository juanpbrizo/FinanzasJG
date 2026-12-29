import { useState } from 'react'
import { AlertCircle, Lock } from 'lucide-react'
import { useCerrarPeriodo, useReabrirPeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import Button from '../../../components/ui/Button'
import Modal from '../../../components/ui/Modal'

/**
 * Botón para cerrar un período (o reabrirlo si ya está cerrado).
 * Abre modal de confirmación explicando las implicaciones.
 */
export default function BotonCerrarPeriodo({ periodo, periodoEstado, onSuccess }) {
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState(null)
  const cerrar = useCerrarPeriodo()
  const sinFondos = useSinFondos()

  if (periodoEstado === 'cerrado') {
    return <BotonReabrirPeriodo periodo={periodo} onSuccess={onSuccess} />
  }

  const handleConfirm = async () => {
    setError(null)
    try {
      await cerrar.mutateAsync(periodo)
      setShowConfirm(false)
      onSuccess?.()
    } catch (err) {
      console.error('Error al cerrar período:', err)
      setError(err?.message ?? 'No se pudo cerrar el período')
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setShowConfirm(true)}
        className="text-red-600 hover:bg-red-50 border-red-200"
      >
        Cerrar Mes
      </Button>

      <Modal isOpen={showConfirm} onClose={() => setShowConfirm(false)} title="Cerrar Período">
        <div className="space-y-4">
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-amber-900">El mes queda congelado</p>
              <p className="text-sm text-amber-800 mt-1">
                Una vez cerrado, este período pasará a modo <strong>solo lectura</strong>. No podrás
                editar:
              </p>
              <ul className="text-sm text-amber-800 mt-2 ml-4 list-disc space-y-1">
                <li>Movimientos (gastos)</li>
                <li>Ingresos</li>
                {!sinFondos && (
                  <>
                    <li>Fondos presupuestados</li>
                    <li>Transferencias entre fondos</li>
                  </>
                )}
              </ul>
            </div>
          </div>

          <p className="text-gray-600 text-sm">
            Los datos históricos se conservan para auditoría y análisis. Si necesitás corregir algo,
            podés reabrir el mes desde este mismo botón.
          </p>

          {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowConfirm(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirm}
              disabled={cerrar.isPending}
              isLoading={cerrar.isPending}
            >
              Cerrar Período
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

function BotonReabrirPeriodo({ periodo, onSuccess }) {
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState(null)
  const reabrir = useReabrirPeriodo()

  const handleConfirm = async () => {
    setError(null)
    try {
      await reabrir.mutateAsync(periodo)
      setShowConfirm(false)
      onSuccess?.()
    } catch (err) {
      console.error('Error al reabrir período:', err)
      setError(err?.message ?? 'No se pudo reabrir el período')
    }
  }

  return (
    <>
      <div className="flex items-center gap-2 text-gray-600 text-sm">
        <Lock className="w-4 h-4" />
        <span>Período cerrado</span>
        <Button variant="outline" size="sm" onClick={() => setShowConfirm(true)}>
          Reabrir
        </Button>
      </div>

      <Modal isOpen={showConfirm} onClose={() => setShowConfirm(false)} title="Reabrir Período">
        <div className="space-y-4">
          <p className="text-sm text-gray-700">
            El mes vuelve a aceptar cambios en gastos, ingresos y pases de plata. Cuando termines,
            cerralo de nuevo.
          </p>
          {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowConfirm(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={reabrir.isPending}
              isLoading={reabrir.isPending}
            >
              Reabrir mes
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
