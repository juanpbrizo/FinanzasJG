import { useState } from 'react'
import { useCorregirDeuda } from '@finanzasjg/core/deudas/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'

/** Intereses o refinanciación: cambia lo que se debe sin que sea un pago. */
export default function CorregirSaldo({ deuda, onListo }) {
  const corregir = useCorregirDeuda()
  const [saldo, setSaldo] = useState(String(deuda.saldo))
  const [nota, setNota] = useState('')

  const enviar = (e) => {
    e.preventDefault()
    corregir.mutate(
      { id: deuda.id, saldo: saldo === '' ? NaN : Number(saldo), nota },
      { onSuccess: () => onListo('Saldo corregido') },
    )
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <p className="text-sm text-slate-600">
        Hoy figura {formatEnMoneda(deuda.moneda, deuda.saldo)}. Usalo si te sumaron intereses o
        refinanciaste. Queda anotado y no mueve plata del mes.
      </p>
      <Input
        id="deuda-saldo"
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        label={`Cuánto debés hoy (${deuda.moneda === 'USD' ? 'USD' : '$'})`}
        value={saldo}
        onChange={(e) => setSaldo(e.target.value)}
        autoFocus
      />
      <Input
        id="deuda-motivo"
        label="Motivo (opcional)"
        placeholder="Ej: Intereses de enero"
        value={nota}
        onChange={(e) => setNota(e.target.value)}
      />
      {corregir.error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {corregir.error.message}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" isLoading={corregir.isPending}>
          Guardar saldo
        </Button>
      </div>
    </form>
  )
}
