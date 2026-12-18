import { useState } from 'react'
import { formatMonthLabel } from '@finanzasjg/core/formatters'
import { useCerrarPeriodo, useReabrirPeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { confirmar } from '../lib/confirmar'
import { MensajeError } from './Formulario'
import { Boton } from './ui'

/** Cerrar el mes (queda en solo lectura y el sobrante pasa al siguiente) o reabrirlo. */
export function CierreMes({ periodo, cerrado }: { periodo: string; cerrado: boolean }) {
  const cerrar = useCerrarPeriodo()
  const reabrir = useReabrirPeriodo()
  const [error, setError] = useState<string | null>(null)
  const mes = formatMonthLabel(periodo)

  const alTocar = async () => {
    setError(null)
    const ok = cerrado
      ? await confirmar(
          'Reabrir mes',
          `¿Reabrir ${mes}? Vas a poder volver a cambiar sus gastos.`,
          'Reabrir',
        )
      : await confirmar(
          'Cerrar mes',
          `¿Cerrar ${mes}? Los gastos quedan en solo lectura y lo que sobró pasa al mes siguiente. Después lo podés reabrir.`,
          'Cerrar mes',
        )
    if (!ok) return
    try {
      if (cerrado) await reabrir.mutateAsync(periodo)
      else await cerrar.mutateAsync(periodo)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const ocupado = cerrar.isPending || reabrir.isPending
  return (
    <>
      <MensajeError>{error}</MensajeError>
      <Boton
        secundario
        titulo={ocupado ? 'Un momento…' : cerrado ? 'Reabrir el mes' : 'Cerrar el mes'}
        desactivado={ocupado}
        onPress={alTocar}
      />
    </>
  )
}
