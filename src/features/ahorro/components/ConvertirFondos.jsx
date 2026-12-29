import { useState } from 'react'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useConvertirFondos, useSimularConversion } from '@finanzasjg/core/frascos/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'

function Comparacion({ titulo, antes, despues }) {
  return (
    <p className="flex flex-wrap justify-between gap-x-3">
      <span>{titulo}</span>
      <span>
        {formatCurrency(antes)} → <strong>{formatCurrency(despues)}</strong>
      </span>
    </p>
  )
}

/**
 * Pasa los fondos de ahorro a frascos. La persona confirma cada saldo y ve
 * cómo queda el mes antes de guardar nada.
 */
export default function ConvertirFondos({ fondos, onListo }) {
  const sinFondos = useSinFondos()
  const simular = useSimularConversion()
  const convertir = useConvertirFondos()
  const [valores, setValores] = useState(() =>
    Object.fromEntries(
      fondos.map((f) => [
        f.plantilla_id,
        { saldo: String(f.saldo), tope: String(f.tope ?? ''), aporte: String(f.aporte ?? '') },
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
      fecha: f.fecha,
      saldo: Number(v.saldo || 0),
      tope: Number(v.tope) || null,
      aporte: Number(v.aporte) || null,
    }
  })
  const conCargos = fondos.filter((f) => f.cargos.length > 0)
  const vista = simular.data
  const error = simular.error ?? convertir.error

  const guardar = async () => {
    try {
      // Al terminar ya no quedan fondos y este cuadro desaparece: se avisa igual.
      await convertir.mutateAsync(elegidos)
      onListo('Listo, tus fondos ya son frascos')
    } catch {
      // Se muestra arriba del botón.
    }
  }

  return (
    <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Pasá tus fondos de ahorro a frascos
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Revisá cuánto hay en cada uno y corregilo si no coincide. No se borra nada: los meses
          anteriores quedan como están.
        </p>
      </div>

      {conCargos.map((f) => (
        <p key={f.plantilla_id} className="rounded bg-amber-50 p-3 text-sm text-amber-900">
          {f.cargos.join(', ')} se cobra de {f.nombre}. Cambiale la categoría antes de convertir.
        </p>
      ))}

      <ul className="divide-y divide-slate-100">
        {fondos.map((f) => {
          const v = valores[f.plantilla_id]
          const campo = (nombre, label, placeholder) => (
            <Input
              id={`${nombre}-${f.plantilla_id}`}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              label={label}
              placeholder={placeholder}
              value={v[nombre]}
              onChange={cambiar(f.plantilla_id, nombre)}
            />
          )
          return (
            <li key={f.plantilla_id} className="space-y-2 py-3">
              <p className="font-medium text-slate-900">{f.nombre}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {campo('saldo', 'Ahorrado hoy')}
                {campo('tope', 'Tope', 'Sin tope')}
                {campo('aporte', 'Se guarda solo por mes', 'A mano')}
              </div>
            </li>
          )
        })}
      </ul>

      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error.message}
        </p>
      )}

      {vista && (
        <div className="space-y-1 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
          <p className="font-medium text-slate-900">
            Así queda{vista.periodo ? ` ${formatMonthLabel(vista.periodo)}` : ''}
          </p>
          <Comparacion
            titulo="Dinero disponible"
            antes={vista.disponible_antes}
            despues={vista.disponible_despues}
          />
          {!sinFondos && (
            <Comparacion
              titulo="Sin asignar"
              antes={vista.sin_asignar_antes}
              despues={vista.sin_asignar_despues}
            />
          )}
          {vista.fondos.map((f) => (
            <p key={f.plantilla_id} className="flex flex-wrap justify-between gap-x-3">
              <span>Frasco {f.nombre}</span>
              <strong>{formatCurrency(f.saldo)}</strong>
            </p>
          ))}
          <p className="pt-1 text-xs text-slate-500">
            Lo disponible baja porque lo que está en un frasco deja de contarse ahí.
          </p>
        </div>
      )}

      <div className="flex justify-end gap-3">
        {vista ? (
          <Button onClick={guardar} isLoading={convertir.isPending}>
            Convertir a frascos
          </Button>
        ) : (
          <Button
            onClick={() => simular.mutate(elegidos)}
            isLoading={simular.isPending}
            disabled={conCargos.length > 0}
          >
            Ver cómo queda
          </Button>
        )}
      </div>
    </section>
  )
}
