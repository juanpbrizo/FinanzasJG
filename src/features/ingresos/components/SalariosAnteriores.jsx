import { useState } from 'react'
import { desplazarPeriodo, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import {
  useBorrarSalarioAnterior,
  useGuardarSalarioAnterior,
  useSalariosAnteriores,
} from '@finanzasjg/core/ingresos/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'

/** Salarios de antes de usar la app: solo para la evolución. */
export default function SalariosAnteriores({ primerMes, conSalario }) {
  const { data: anteriores } = useSalariosAnteriores()
  const guardar = useGuardarSalarioAnterior()
  const borrar = useBorrarSalarioAnterior()
  const [mes, setMes] = useState(() =>
    desplazarPeriodo(primerMes ?? periodoActual(), -1).slice(0, 7),
  )
  const [monto, setMonto] = useState('')
  const [moneda, setMoneda] = useState('ARS')
  const error = guardar.error ?? borrar.error
  const yaEsta = conSalario.includes(`${mes}-01`)

  const enviar = (e) => {
    e.preventDefault()
    guardar.mutate(
      { periodo: `${mes}-01`, monto: Number(monto), moneda },
      {
        // Queda listo para cargar el mes anterior a ese.
        onSuccess: () => {
          setMes(desplazarPeriodo(`${mes}-01`, -1).slice(0, 7))
          setMonto('')
        },
      },
    )
  }

  return (
    <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Salarios de meses anteriores</h2>
        <p className="text-sm text-slate-600">
          Cargá lo que cobrabas antes de usar la app. Solo se usa en estos gráficos: no cambia tu
          plata disponible.
        </p>
      </div>
      <form onSubmit={enviar} className="grid items-end gap-3 sm:grid-cols-4">
        <Input
          id="salario-mes"
          type="month"
          label="Mes"
          value={mes}
          max={periodoActual().slice(0, 7)}
          onChange={(e) => setMes(e.target.value)}
          required
        />
        <Input
          id="salario-monto"
          type="number"
          inputMode="decimal"
          label="Salario"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          min="0.01"
          step="0.01"
          required
        />
        <div>
          <label
            htmlFor="salario-moneda"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Moneda
          </label>
          <select
            id="salario-moneda"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value)}
            className="block w-full rounded-md border-0 px-3 py-3 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900"
          >
            <option value="ARS">Pesos</option>
            <option value="USD">Dólares</option>
          </select>
        </div>
        <Button type="submit" disabled={guardar.isPending || yaEsta}>
          {guardar.isPending ? 'Guardando...' : 'Agregar'}
        </Button>
      </form>
      {yaEsta && (
        <p className="text-sm text-slate-600">
          Ese mes ya tiene un ingreso fijo cargado. Se cambia desde el mes.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error.message}
        </p>
      )}
      {anteriores?.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm">
          {anteriores.map((s) => (
            <li key={s.periodo} className="flex items-center justify-between gap-3 py-2">
              <span className="text-slate-700">{formatMonthLabel(s.periodo)}</span>
              <span className="flex items-center gap-3">
                <span className="font-medium text-slate-900">
                  {formatEnMoneda(s.moneda, s.monto)}
                </span>
                <button
                  type="button"
                  onClick={() => borrar.mutate(s.periodo)}
                  disabled={borrar.isPending}
                  aria-label={`Borrar el salario de ${formatMonthLabel(s.periodo)}`}
                  className="text-xs text-slate-500 underline hover:text-slate-900"
                >
                  Borrar
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
