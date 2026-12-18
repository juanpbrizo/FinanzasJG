import { createContext, useContext } from 'react'

export const ConfirmContext = createContext(null)

/**
 * Devuelve `confirm(opciones) => Promise<boolean>`, un reemplazo de
 * `window.confirm` con el diálogo propio de la app (funciona igual en web y en
 * una futura app nativa).
 *
 * opciones: { titulo, mensaje, textoConfirmar = 'Confirmar', peligro = false }
 */
export function useConfirm() {
  const confirm = useContext(ConfirmContext)
  if (!confirm) throw new Error('useConfirm debe usarse dentro de <ConfirmProvider>')
  return confirm
}
