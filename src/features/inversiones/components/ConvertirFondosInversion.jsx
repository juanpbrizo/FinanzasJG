import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useFondosPorConvertir } from '@finanzasjg/core/frascos/hooks'
import { CAPITALIZACIONES } from '@finanzasjg/core/inversiones/calcular'
import {
  useConvertirFondosInversion,
  useSimularConversionInversion,
} from '@finanzasjg/core/inversiones/hooks'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Selector from '../../ahorro/components/Selector'
import { MensajeError } from './Controles'

function Fila({ titulo, children }) {
  return (
    <p className="flex flex-wrap justify-between gap-x-3">
      <span>{titulo}</span>
      <span>{children}</span>
    </p>
  )
}

/**
 * Pasa los fondos de inversión a la sección nueva. La persona confirma cada
 * saldo y su TNA, y ve cómo queda el mes antes de guardar nada.
 */
export default function ConvertirFondosInversion({ fondos, onListo }) {
  const { data: deAhorro } = useFondosPorConvertir()
  const simular = useSimularConversionInversion()
  const convertir = useConvertirFondosInversion()
  const [valores, setValores] = useState(() =>
    Object.fromEntries(
      fondos.map((f) => [
        f.plantilla_id,
        { saldo: String(f.saldo), tna: '', capitalizacion: '6', aporte: String(f.aporte ?? '') },
      ]),
    ),
  )
  const cambiar = (id, campo) => (e) => {
    setValores((v) => ({ ...v, [id]: { ...v[id], [campo]: e.target.value } }))
    simular.reset()
    convertir.reset()
  }
  const elegidos = fondos.map((f) => {
    const v = valores[f.plantilla_id]
    return {
      plantilla_id: f.plantilla_id,
      saldo: Number(v.saldo || 0),
      tna: v.tna === '' ? null : Number(v.tna),
      capitalizacion: Number(v.capitalizacion),
      aporte: Number(v.aporte) || null,
    }
  })
  const conCargos = fondos.filter((f) => f.cargos.length > 0)
  const faltaAhorro = deAhorro?.length > 0
  const vista = simular.data

  const guardar = async () => {
    try {
      // Al terminar ya no quedan fondos y este cuadro desaparece: se avisa igual.
      await convertir.mutateAsync(elegidos)
      onListo('Listo, tus fondos ya son inversiones')
    } catch {
      // Se muestra arriba del botón.
    }
  }

  return (
    <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Pasá tus fondos de inversión acá</h2>
        <p className="mt-1 text-sm text-slate-600">
          Revisá cuánto hay en cada uno y poné la TNA que esperás. No se borra nada: los meses
          anteriores quedan como están.
        </p>
      </div>
      {faltaAhorro && (
        <p className="rounded bg-amber-50 p-3 text-sm text-amber-900">
          Primero{' '}
          <Link to="/ahorro" className="font-medium underline">
            pasá tus fondos de ahorro a frascos
          </Link>
          , para que cada saldo quede en su lugar.
        </p>
      )}
      {conCargos.map((f) => (
        <p key={f.plantilla_id} className="rounded bg-amber-50 p-3 text-sm text-amber-900">
          {f.cargos.join(', ')} se cobra de {f.nombre}. Cambiale la categoría antes de convertir.
        </p>
      ))}
      <ul className="divide-y divide-slate-100">
        {fondos.map((f) => {
          const id = f.plantilla_id
          const v = valores[id]
          const campo = (nombre, label, placeholder) => (
            <Input
              id={`${nombre}-${id}`}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              label={label}
              placeholder={placeholder}
              value={v[nombre]}
              onChange={cambiar(id, nombre)}
            />
          )
          return (
            <li key={id} className="space-y-2 py-3">
              <p className="font-medium text-slate-900">{f.nombre}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {campo('saldo', 'Invertido hoy')}
                {campo('tna', 'TNA estimada (%)')}
                <Selector
                  id={`capitalizacion-${id}`}
                  label="Cada cuánto se suma el interés"
                  value={v.capitalizacion}
                  onChange={cambiar(id, 'capitalizacion')}
                >
                  {CAPITALIZACIONES.map(([meses, texto]) => (
                    <option key={meses} value={meses}>
                      {texto}
                    </option>
                  ))}
                </Selector>
                {campo('aporte', 'Se invierte solo por mes', 'A mano')}
              </div>
            </li>
          )
        })}
      </ul>
      <MensajeError>{(simular.error ?? convertir.error)?.message}</MensajeError>
      {vista && (
        <div className="space-y-1 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
          <p className="font-medium text-slate-900">
            Así queda{vista.periodo ? ` ${formatMonthLabel(vista.periodo)}` : ''}
          </p>
          <Fila titulo="Dinero disponible">
            {formatCurrency(vista.disponible_antes)} →{' '}
            <strong>{formatCurrency(vista.disponible_despues)}</strong>
          </Fila>
          <Fila titulo="Sin asignar">
            {formatCurrency(vista.sin_asignar_antes)} →{' '}
            <strong>{formatCurrency(vista.sin_asignar_despues)}</strong>
          </Fila>
          {vista.fondos.map((f) => (
            <Fila key={f.plantilla_id} titulo={`Inversión ${f.nombre}`}>
              <strong>{formatCurrency(f.saldo)}</strong>
            </Fila>
          ))}
          <p className="pt-1 text-xs text-slate-500">
            Lo disponible baja porque lo invertido deja de contarse ahí.
          </p>
        </div>
      )}
      <div className="flex justify-end">
        {vista ? (
          <Button onClick={guardar} isLoading={convertir.isPending}>
            Convertir a inversiones
          </Button>
        ) : (
          <Button
            onClick={() => simular.mutate(elegidos)}
            isLoading={simular.isPending}
            disabled={conCargos.length > 0 || faltaAhorro}
          >
            Ver cómo queda
          </Button>
        )}
      </div>
    </section>
  )
}
