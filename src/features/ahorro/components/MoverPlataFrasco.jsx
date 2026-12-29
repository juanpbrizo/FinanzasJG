import { useState } from 'react'
import { formatCurrency } from '@finanzasjg/core/formatters'
import {
  errorDelPase,
  excesoDelTope,
  faltaParaElTope,
  pesosDelPase,
} from '@finanzasjg/core/frascos/calcular'
import { useFrascos, useMoverPlataFrasco } from '@finanzasjg/core/frascos/hooks'
import { formatEnMoneda, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { cuentasDelMes } from '@finanzasjg/core/presupuesto/cuentasDelMes'
import { useFondosMensuales, useResumenPeriodo } from '@finanzasjg/core/presupuesto/hooks'
import {
  nombreSinAsignar,
  origenesDePlata,
  SIN_ASIGNAR,
} from '@finanzasjg/core/presupuesto/moverPlata'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Selector from './Selector'

/**
 * Guarda plata en un frasco (desde "sin asignar" o un fondo) o la saca.
 * Lo que se saca vuelve a estar disponible en el mes.
 */
export default function MoverPlataFrasco({
  periodoId,
  sentido,
  frascoId = '',
  montoInicial = '',
  onListo,
  onCancelar,
}) {
  const { data: frascos } = useFrascos()
  const { data: resumen } = useResumenPeriodo(periodoId)
  const { data: fondos } = useFondosMensuales(periodoId)
  const { data: cotizaciones } = useCotizaciones()
  const mover = useMoverPlataFrasco()

  const [elegido, setElegido] = useState(frascoId)
  const [monto, setMonto] = useState(String(montoInicial))
  const [origenId, setOrigenId] = useState(SIN_ASIGNAR)
  const [tipoCotizacion, setTipoCotizacion] = useState('mep')
  const [cotizacionManual, setCotizacionManual] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState(null)
  const [exceso, setExceso] = useState(null)

  const guardar = sentido === 'guardar'
  // Con un solo frasco no hace falta elegirlo.
  const frasco =
    (frascos ?? []).find((f) => f.id === elegido) ??
    (frascos?.length === 1 ? frascos[0] : undefined)
  const enDolares = frasco?.moneda === 'USD'
  const cotizacion = Number(
    tipoCotizacion === 'manual' ? cotizacionManual : (cotizaciones?.[tipoCotizacion]?.valor ?? 0),
  )
  const pesos = frasco && enDolares ? pesosDelPase('USD', Number(monto), cotizacion) : null
  const falta = frasco ? faltaParaElTope(frasco) : null
  const origenes = origenesDePlata(resumen, fondos)
  const { sinFondos } = cuentasDelMes(resumen)

  const cambiar = (poner) => (e) => {
    poner(e.target.value)
    setError(null)
    setExceso(null)
  }

  const enviar = async (valor, topeNuevo) => {
    const problema = errorDelPase(frasco, {
      sentido,
      monto: valor,
      cotizacion,
      origen: origenes.find((o) => o.id === origenId),
    })
    setError(problema)
    if (problema) return
    const seExcede = guardar && !topeNuevo ? excesoDelTope(frasco, valor) : null
    setExceso(seExcede)
    if (seExcede) return
    try {
      await mover.mutateAsync({
        frasco,
        periodoId,
        sentido,
        monto: valor,
        origenId,
        cotizacion,
        tipoCotizacion,
        nota,
        topeNuevo,
      })
      const texto = formatEnMoneda(frasco.moneda, valor)
      onListo(
        guardar
          ? `Guardaste ${texto} en ${frasco.nombre}`
          : `Sacaste ${texto} de ${frasco.nombre}. Ya está disponible`,
      )
    } catch (err) {
      setError(err?.message ?? 'No se pudo mover la plata')
    }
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
        id="frasco"
        label="Frasco"
        value={frasco?.id ?? ''}
        onChange={cambiar(setElegido)}
        disabled={Boolean(frascoId)}
      >
        <option value="">Elegí un frasco</option>
        {(frascos ?? []).map((f) => (
          <option key={f.id} value={f.id}>
            {f.nombre} (hay {formatEnMoneda(f.moneda, f.saldo)})
          </option>
        ))}
      </Selector>

      <div>
        <Input
          id="frasco-monto"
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
        {guardar && falta > 0 && (
          <p className="mt-1 text-xs text-slate-500">
            Faltan {formatEnMoneda(frasco.moneda, falta)} para el tope.
          </p>
        )}
      </div>

      {enDolares && (
        <div className="space-y-2 rounded-md bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-3">
            <Selector
              id="frasco-dolar"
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
              id="frasco-cotizacion"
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
              : guardar
                ? `Se descuentan ${formatCurrency(pesos)} de lo disponible.`
                : `Vuelven ${formatCurrency(pesos)} a lo disponible.`}
          </p>
        </div>
      )}

      {guardar ? (
        <Selector
          id="frasco-origen"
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
          La plata vuelve a «{nombreSinAsignar(sinFondos)}» de este mes. No cuenta como un ingreso.
        </p>
      )}

      <Input
        id="frasco-nota"
        label={guardar ? 'Nota (opcional)' : 'Para qué la sacás (opcional)'}
        placeholder={guardar ? '' : 'Ej: Arreglo del auto'}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
      />

      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {exceso ? (
        <div role="alert" className="space-y-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            {exceso.falta > 0
              ? `Te pasás del tope: a ${frasco.nombre} le faltan ${formatEnMoneda(frasco.moneda, exceso.falta)}.`
              : `${frasco.nombre} ya está lleno.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {exceso.falta > 0 && (
              <Button size="sm" onClick={() => enviar(exceso.falta)} isLoading={mover.isPending}>
                Guardar solo lo que falta
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => enviar(Number(monto), exceso.topeNuevo)}
              disabled={mover.isPending}
            >
              Subir el tope a {formatEnMoneda(frasco.moneda, exceso.topeNuevo)}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onCancelar} disabled={mover.isPending}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={mover.isPending}>
            {guardar ? 'Guardar en el frasco' : 'Sacar del frasco'}
          </Button>
        </div>
      )}
    </form>
  )
}
