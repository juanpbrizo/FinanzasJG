import { useState } from 'react'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { useAjustarInversion } from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import { MensajeError } from './Controles'

/** La persona dice cuánto tiene hoy; con eso se calcula lo que rindió de verdad. */
export default function AjustarInversion({ inversion, onListo, onCancelar }) {
  const ajustar = useAjustarInversion()
  const [capital, setCapital] = useState('')
  const [fecha, setFecha] = useState(hoyLocal)
  const [nota, setNota] = useState('')
  const enviar = (e) => {
    e.preventDefault()
    ajustar.mutate(
      {
        inversionId: inversion.id,
        capital: capital === '' ? NaN : Number(capital),
        fecha: fecha || hoyLocal(),
        nota,
      },
      { onSuccess: () => onListo('Capital ajustado') },
    )
  }
  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <p className="text-sm text-slate-600">
        La app tiene anotados {formatEnMoneda(inversion.moneda, inversion.capital)}. Escribí cuánto
        hay de verdad, contando todo lo que ya pusiste y retiraste. No mueve plata del mes.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="ajuste-capital"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          label={`Cuánto tenés (${inversion.moneda === 'USD' ? 'USD' : '$'})`}
          value={capital}
          onChange={(e) => setCapital(e.target.value)}
          autoFocus
        />
        <Input
          id="ajuste-fecha"
          type="date"
          max={hoyLocal()}
          min={inversion.fechaAjuste ?? undefined}
          label="Fecha"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
      </div>
      <Input
        id="ajuste-nota"
        label="Nota (opcional)"
        value={nota}
        onChange={(e) => setNota(e.target.value)}
      />
      <MensajeError>{ajustar.error?.message}</MensajeError>
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={onCancelar} disabled={ajustar.isPending}>
          Cancelar
        </Button>
        <Button type="submit" isLoading={ajustar.isPending}>
          Guardar ajuste
        </Button>
      </div>
    </form>
  )
}
