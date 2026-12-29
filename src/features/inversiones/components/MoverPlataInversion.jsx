import { useState } from 'react'
import { formatCurrency, hoyLocal } from '@finanzasjg/core/formatters'
import { errorDelPase, pesosDelPase } from '@finanzasjg/core/frascos/calcular'
import { useInversiones, useMoverPlataInversion } from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { useFondosMensuales, useResumenPeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { origenesDePlata, SIN_ASIGNAR } from '@finanzasjg/core/presupuesto/moverPlata'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Selector from '../../ahorro/components/Selector'
import { MensajeError } from './Controles'

/**
 * Invierte plata (desde "sin asignar" o un fondo) o la retira.
 * Lo que se retira vuelve a estar disponible en el mes; no es un ingreso.
 */
export default function MoverPlataInversion({
  periodoId,
  sentido,
  inversionId = '',
  montoInicial = '',
  onListo,
  onCancelar,
}) {
  const { data: inversiones } = useInversiones()
  const { data: resumen } = useResumenPeriodo(periodoId)
  const { data: fondos } = useFondosMensuales(periodoId)
  const { data: cotizaciones } = useCotizaciones()
  const mover = useMoverPlataInversion()

  const [elegida, setElegida] = useState(inversionId)
  const [monto, setMonto] = useState(String(montoInicial))
  const [fecha, setFecha] = useState(hoyLocal)
  const [origenId, setOrigenId] = useState(SIN_ASIGNAR)
  const [tipoCotizacion, setTipoCotizacion] = useState('mep')
  const [cotizacionManual, setCotizacionManual] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState(null)

  const invertir = sentido === 'invertir'
  // Con una sola inversión no hace falta elegirla.
  const inversion =
    (inversiones ?? []).find((i) => i.id === elegida) ??
    (inversiones?.length === 1 ? inversiones[0] : undefined)
  const enDolares = inversion?.moneda === 'USD'
  const cotizacion = Number(
    tipoCotizacion === 'manual' ? cotizacionManual : (cotizaciones?.[tipoCotizacion]?.valor ?? 0),
  )
  const pesos = enDolares ? pesosDelPase('USD', Number(monto), cotizacion) : null
  const origenes = origenesDePlata(resumen, fondos)
  const cambiar = (poner) => (e) => {
    poner(e.target.value)
    setError(null)
  }

  const enviar = async (e) => {
    e.preventDefault()
    const problema = inversion
      ? errorDelPase(
          { nombre: inversion.nombre, moneda: inversion.moneda, saldo: inversion.capital },
          {
            sentido: invertir ? 'guardar' : 'sacar',
            monto: Number(monto),
            cotizacion,
            origen: origenes.find((o) => o.id === origenId),
          },
        )
      : 'Elegí una inversión.'
    setError(problema)
    if (problema) return
    try {
      await mover.mutateAsync({
        inversion,
        periodoId,
        sentido,
        monto: Number(monto),
        fecha: fecha || hoyLocal(),
        origenId,
        cotizacion,
        tipoCotizacion,
        nota,
      })
      const texto = formatEnMoneda(inversion.moneda, Number(monto))
      onListo(
        invertir
          ? `Invertiste ${texto} en ${inversion.nombre}`
          : `Retiraste ${texto} de ${inversion.nombre}. Ya está disponible`,
      )
    } catch (err) {
      setError(err?.message ?? 'No se pudo mover la plata')
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Selector
        id="inversion"
        label="Inversión"
        value={inversion?.id ?? ''}
        onChange={cambiar(setElegida)}
        disabled={Boolean(inversionId)}
      >
        <option value="">Elegí una inversión</option>
        {(inversiones ?? []).map((i) => (
          <option key={i.id} value={i.id}>
            {i.nombre} (hay {formatEnMoneda(i.moneda, i.capital)})
          </option>
        ))}
      </Selector>
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="inversion-monto"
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
        <Input
          id="inversion-fecha"
          type="date"
          max={hoyLocal()}
          label="Fecha"
          value={fecha}
          onChange={cambiar(setFecha)}
        />
      </div>
      {enDolares && (
        <div className="space-y-2 rounded-md bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-3">
            <Selector
              id="inversion-dolar"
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
              id="inversion-cotizacion"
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
              : invertir
                ? `Se descuentan ${formatCurrency(pesos)} de lo disponible.`
                : `Vuelven ${formatCurrency(pesos)} a lo disponible.`}
          </p>
        </div>
      )}
      {invertir ? (
        <Selector
          id="inversion-origen"
          label="De dónde sale"
          value={origenId}
          onChange={cambiar(setOrigenId)}
        >
          {origenes.map((o) => (
            <option key={o.id} value={o.id} disabled={o.disponible <= 0}>
              {o.nombre} (hay {formatCurrency(o.disponible)})
            </option>
          ))}
        </Selector>
      ) : (
        <p className="text-sm text-slate-600">
          La plata vuelve a «Sin asignar» de este mes. No cuenta como un ingreso. Si tu inversión
          cambió de valor, ajustá primero el capital.
        </p>
      )}
      <Input
        id="inversion-nota"
        label="Nota (opcional)"
        value={nota}
        onChange={(e) => setNota(e.target.value)}
      />
      <MensajeError>{error}</MensajeError>
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={onCancelar} disabled={mover.isPending}>
          Cancelar
        </Button>
        <Button type="submit" isLoading={mover.isPending}>
          {invertir ? 'Invertir' : 'Retirar'}
        </Button>
      </div>
    </form>
  )
}
