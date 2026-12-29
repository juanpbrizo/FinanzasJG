import { useState } from 'react'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import {
  cuentasParaPagar,
  errorDelPago,
  origenDelPago,
  pagaDeMas,
} from '@finanzasjg/core/deudas/calcular'
import { useDeudas, usePagarDeuda } from '@finanzasjg/core/deudas/hooks'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { pesosDelPase } from '@finanzasjg/core/frascos/calcular'
import { formatEnMoneda, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { useFondosMensuales, useResumenPeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { origenesDePlata } from '@finanzasjg/core/presupuesto/moverPlata'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Selector from '../../ahorro/components/Selector'

/** Paga una deuda desde "sin asignar" o un fondo. Baja lo que se debe. */
export default function PagarDeuda({ periodoId, deudaId = '', onListo, onCancelar }) {
  const { data: todas } = useDeudas()
  const { data: resumen } = useResumenPeriodo(periodoId)
  const { data: fondos } = useFondosMensuales(periodoId)
  const { data: cotizaciones } = useCotizaciones()
  const { data: cuentas } = useSaldosCuentas()
  const pagar = usePagarDeuda()

  const [elegida, setElegida] = useState(deudaId)
  const [monto, setMonto] = useState('')
  // null = todavia no lo toco: se usa la sugerencia.
  const [origenElegido, setOrigenElegido] = useState(null)
  const [tipoCotizacion, setTipoCotizacion] = useState('mep')
  const [cotizacionManual, setCotizacionManual] = useState('')
  const [cuentaId, setCuentaId] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState(null)
  const [deMas, setDeMas] = useState(false)

  const deudas = (todas ?? []).filter((d) => d.saldo > 0 || d.id === deudaId)
  // Con una sola deuda no hace falta elegirla.
  const deuda =
    deudas.find((d) => d.id === elegida) ?? (deudas.length === 1 ? deudas[0] : undefined)
  const enDolares = deuda?.moneda === 'USD'
  const cotizacion = Number(
    tipoCotizacion === 'manual' ? cotizacionManual : (cotizaciones?.[tipoCotizacion]?.valor ?? 0),
  )
  const pesos = enDolares ? pesosDelPase('USD', Number(monto), cotizacion) : null
  const origenes = origenesDePlata(resumen, fondos)
  const origenId = origenElegido ?? origenDelPago(deuda, fondos)
  const cuentasPosibles = cuentasParaPagar(cuentas, deuda?.moneda)

  const cambiar = (poner) => (e) => {
    poner(e.target.value)
    setError(null)
    setDeMas(false)
  }

  const enviar = async (valor) => {
    setDeMas(false)
    if (pagaDeMas(deuda, valor)) {
      setError(null)
      setDeMas(true)
      return
    }
    const problema = errorDelPago(deuda, {
      monto: valor,
      cotizacion,
      origen: origenes.find((o) => o.id === origenId),
    })
    setError(problema)
    if (problema) return
    try {
      await pagar.mutateAsync({
        deuda,
        periodoId,
        monto: valor,
        origenId,
        cotizacion,
        tipoCotizacion,
        cuentaId: cuentasPosibles.some((c) => c.id === cuentaId) ? cuentaId : undefined,
        nota,
      })
      const queda = Math.round((deuda.saldo - valor) * 100) / 100
      onListo(
        queda > 0
          ? `Pagaste ${formatEnMoneda(deuda.moneda, valor)} de ${deuda.nombre}. Te quedan ${formatEnMoneda(deuda.moneda, queda)}`
          : `Terminaste de pagar ${deuda.nombre}`,
      )
    } catch (err) {
      setError(err?.message ?? 'No se pudo registrar el pago')
    }
  }

  if (todas && deudas.length === 0) {
    return <p className="text-sm text-slate-600">No te queda ninguna deuda por pagar.</p>
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        enviar(Number(monto))
      }}
      className="space-y-4"
      noValidate
    >
      <Selector
        id="deuda"
        label="Deuda"
        value={deuda?.id ?? ''}
        onChange={(e) => {
          setOrigenElegido(null)
          cambiar(setElegida)(e)
        }}
        disabled={Boolean(deudaId)}
      >
        <option value="">Elegí una deuda</option>
        {deudas.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nombre} (debés {formatEnMoneda(d.moneda, d.saldo)})
          </option>
        ))}
      </Selector>

      <Input
        id="deuda-monto"
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        label={enDolares ? 'Monto en dólares' : 'Monto'}
        placeholder="0,00"
        value={monto}
        onChange={cambiar(setMonto)}
        autoFocus
      />

      {enDolares && (
        <div className="space-y-2 rounded-md bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-3">
            <Selector
              id="deuda-dolar"
              label="Dólar"
              value={tipoCotizacion}
              onChange={cambiar(setTipoCotizacion)}
            >
              {Object.entries(NOMBRE_COTIZACION).map(([tipo, nombre]) => (
                <option key={tipo} value={tipo}>
                  {nombre}
                </option>
              ))}
            </Selector>
            <Input
              id="deuda-cotizacion"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              label="Cotización"
              value={tipoCotizacion === 'manual' ? cotizacionManual : cotizacion || ''}
              onChange={(e) => {
                setTipoCotizacion('manual')
                cambiar(setCotizacionManual)(e)
              }}
            />
          </div>
          <p className="text-sm text-slate-600" aria-live="polite">
            {pesos === null
              ? 'Cargá el monto y la cotización para ver cuánto es en pesos.'
              : `Se descuentan ${formatCurrency(pesos)} de lo disponible.`}
          </p>
        </div>
      )}

      <Selector
        id="deuda-origen"
        label="De dónde sale"
        value={origenId}
        onChange={cambiar(setOrigenElegido)}
      >
        {origenes.map((o) => (
          <option key={o.id} value={o.id} disabled={o.disponible <= 0}>
            {o.nombre} (hay {formatCurrency(o.disponible)})
          </option>
        ))}
      </Selector>

      {cuentasPosibles.length > 0 && (
        <Selector
          id="deuda-cuenta"
          label="Cuenta con la que pagás (opcional)"
          value={cuentaId}
          onChange={cambiar(setCuentaId)}
        >
          <option value="">Sin cuenta</option>
          {cuentasPosibles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
              {c.moneda === 'USD' ? ' (USD)' : ''}
            </option>
          ))}
        </Selector>
      )}

      <Input
        id="deuda-nota"
        label="Nota (opcional)"
        placeholder="Ej: Cuota de enero"
        value={nota}
        onChange={(e) => setNota(e.target.value)}
      />

      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {deMas ? (
        <div role="alert" className="space-y-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            Es más de lo que debés: de {deuda.nombre} faltan{' '}
            {formatEnMoneda(deuda.moneda, deuda.saldo)}.
          </p>
          <Button size="sm" onClick={() => enviar(deuda.saldo)} isLoading={pagar.isPending}>
            Pagar solo lo que falta
          </Button>
        </div>
      ) : (
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onCancelar} disabled={pagar.isPending}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={pagar.isPending}>
            Registrar pago
          </Button>
        </div>
      )}
    </form>
  )
}
