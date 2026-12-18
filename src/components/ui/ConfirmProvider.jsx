import { useCallback, useRef, useState } from 'react'
import Button from './Button'
import Modal from './Modal'
import { ConfirmContext } from './confirmContext'

/**
 * Diálogo de confirmación único para toda la app. Ver `useConfirm`.
 */
export default function ConfirmProvider({ children }) {
  const [opciones, setOpciones] = useState(null)
  const resolverRef = useRef(null)

  const confirm = useCallback(
    (nuevasOpciones) =>
      new Promise((resolve) => {
        resolverRef.current = resolve
        setOpciones(nuevasOpciones)
      }),
    [],
  )

  const cerrar = (resultado) => {
    resolverRef.current?.(resultado)
    resolverRef.current = null
    setOpciones(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        isOpen={Boolean(opciones)}
        onClose={() => cerrar(false)}
        title={opciones?.titulo ?? 'Confirmar'}
      >
        <div className="space-y-4">
          {opciones?.mensaje && <p className="text-sm text-gray-700">{opciones.mensaje}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => cerrar(false)}>
              Cancelar
            </Button>
            <Button
              variant={opciones?.peligro ? 'destructive' : 'primary'}
              onClick={() => cerrar(true)}
            >
              {opciones?.textoConfirmar ?? 'Confirmar'}
            </Button>
          </div>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  )
}
