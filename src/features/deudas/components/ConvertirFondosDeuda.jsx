import { useState } from 'react'
import { armarConversion } from '@finanzasjg/core/deudas/calcular'
import { useConvertirFondosDeuda, useSimularConversionDeuda } from '@finanzasjg/core/deudas/hooks'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import CamposDeuda from './CamposDeuda'

const leer = (v) => ({ ...v, monto: v.monto === '' ? NaN : Number(v.monto) })

/**
 * Pasa los fondos de deuda a esta sección. La persona dice cuánto debe, en una
 * deuda por fondo o en una sola, y ve cómo queda el mes antes de guardar nada.
 */
export default function ConvertirFondosDeuda({ fondos, onListo }) {
  const sinFondos = useSinFondos()
  const simular = useSimularConversionDeuda()
  const convertir = useConvertirFondosDeuda()
  const [juntas, setJuntas] = useState(false)
  const [unida, setUnida] = useState({ nombre: 'Mis deudas', moneda: 'ARS', monto: '' })
  const [porFondo, setPorFondo] = useState(() =>
    Object.fromEntries(
      fondos.map((f) => [f.plantilla_id, { nombre: f.nombre, moneda: 'ARS', monto: '' }]),
    ),
  )
  const cambiar = (poner) => (valor) => {
    poner(valor)
    simular.reset()
    convertir.reset()
  }
  const elegidas = armarConversion(
    fondos,
    Object.fromEntries(Object.entries(porFondo).map(([id, v]) => [id, leer(v)])),
    juntas ? leer(unida) : null,
  )
  const conCargos = fondos.filter((f) => f.cargos.length > 0)
  const vista = simular.data
  const error = simular.error ?? convertir.error

  const guardar = async () => {
    try {
      // Al terminar ya no quedan fondos y este cuadro desaparece: se avisa igual.
      await convertir.mutateAsync(elegidas)
      onListo('Listo, tus deudas ya están en su sección')
    } catch {
      // Se muestra arriba del botón.
    }
  }

  return (
    <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Pasá tus fondos de deuda acá</h2>
        <p className="mt-1 text-sm text-slate-600">
          Las deudas ya no son un fondo del mes. Poné cuánto debés hoy; si ya está paga o ya la
          cargaste, poné 0. No se borra nada: los gastos y los meses anteriores quedan como están.
        </p>
      </div>
      {conCargos.map((f) => (
        <p key={f.plantilla_id} className="rounded bg-amber-50 p-3 text-sm text-amber-900">
          {f.cargos.join(', ')} se cobra de {f.nombre}. Cambiale la categoría antes de pasarlo.
        </p>
      ))}
      {fondos.length > 1 && (
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-800">
          <legend className="sr-only">Cómo cargarlas</legend>
          {[
            [false, 'Una deuda por fondo'],
            [true, 'Una sola con todo'],
          ].map(([valor, texto]) => (
            <label key={texto} className="flex items-center gap-2">
              <input
                type="radio"
                name="juntas"
                checked={juntas === valor}
                onChange={() => cambiar(setJuntas)(valor)}
              />
              {texto}
            </label>
          ))}
        </fieldset>
      )}
      {juntas ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Junta {fondos.map((f) => f.nombre).join(', ')}.</p>
          <Input
            id="unida-nombre"
            label="Nombre de la deuda"
            value={unida.nombre}
            onChange={(e) => cambiar(setUnida)({ ...unida, nombre: e.target.value })}
          />
          <CamposDeuda valor={unida} onChange={cambiar(setUnida)} prefijo="unida" />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {fondos.map((f) => (
            <li key={f.plantilla_id} className="space-y-2 py-3">
              <p className="font-medium text-slate-900">{f.nombre}</p>
              <CamposDeuda
                valor={porFondo[f.plantilla_id]}
                onChange={(v) => cambiar(setPorFondo)({ ...porFondo, [f.plantilla_id]: v })}
                prefijo={f.plantilla_id}
              />
            </li>
          ))}
        </ul>
      )}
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
          {sinFondos ? (
            <p>Tu plata disponible no cambia.</p>
          ) : (
            <>
              <p className="flex flex-wrap justify-between gap-x-3">
                <span>Sin asignar</span>
                <span>
                  {formatCurrency(vista.sin_asignar_antes)} →{' '}
                  <strong>{formatCurrency(vista.sin_asignar_despues)}</strong>
                </span>
              </p>
              <p className="pt-1 text-xs text-slate-500">
                Lo que esos fondos tenían sin gastar queda sin asignar: desde ahí lo podés abonar.
              </p>
            </>
          )}
        </div>
      )}
      <div className="flex justify-end">
        {vista ? (
          <Button onClick={guardar} isLoading={convertir.isPending}>
            Pasar a Deudas
          </Button>
        ) : (
          <Button
            onClick={() => simular.mutate(elegidas)}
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
