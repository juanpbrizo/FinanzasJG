import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import Spinner from '../../components/ui/Spinner'
import { formatCurrency, formatDate, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { FILTROS_VACIOS, hayFiltros } from '@finanzasjg/core/movimientos/filtros'
import { LIMITE_RESULTADOS } from '@finanzasjg/core/movimientos/api'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { useBuscarMovimientos, useDebounce } from '@finanzasjg/core/movimientos/hooks'

const MEDIOS = [
  ['', 'Todos'],
  ['efectivo', 'Efectivo'],
  ['debito', 'Débito'],
  ['credito', 'Crédito'],
  ['transferencia', 'Transferencia'],
]

const MEDIO_LABEL = Object.fromEntries(MEDIOS)

const CAMPO =
  'block w-full rounded-md border-0 px-3 py-2 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900'

function Campo({ label, htmlFor, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </label>
      {children}
    </div>
  )
}

export default function MovimientosPage() {
  const sinFondos = useSinFondos()
  const [filtros, setFiltros] = useState(FILTROS_VACIOS)
  const filtrosEstables = useDebounce(filtros, 300)
  const { data, isLoading, isFetching, error } = useBuscarMovimientos(filtrosEstables)
  const { data: fondosPlantilla } = useFondosPlantilla()

  const set = (campo) => (e) => setFiltros((prev) => ({ ...prev, [campo]: e.target.value }))

  const sumaVisible = useMemo(() => (data?.filas ?? []).reduce((s, f) => s + f.monto, 0), [data])

  const nombresFondo = useMemo(
    () => [...new Set((fondosPlantilla ?? []).map((f) => f.nombre))].sort(),
    [fondosPlantilla],
  )
  const nombresCategoria = useMemo(
    () =>
      [
        ...new Set(
          (fondosPlantilla ?? []).flatMap((f) =>
            (f.categorias_plantilla ?? []).map((c) => c.nombre),
          ),
        ),
      ].sort((a, b) => a.localeCompare(b, 'es')),
    [fondosPlantilla],
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Movimientos</h1>
        <p className="mt-1 text-sm text-slate-600">Buscá gastos y cuotas de todos los meses.</p>
      </div>

      <div className="space-y-3 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="buscar-texto" className="sr-only">
            Buscar por descripción
          </label>
          <input
            id="buscar-texto"
            type="search"
            placeholder="Buscar por descripción (ej: farmacia)"
            value={filtros.texto}
            onChange={set('texto')}
            className={`${CAMPO} pl-9`}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {!sinFondos && (
            <Campo label="Fondo" htmlFor="buscar-fondo">
              <select
                id="buscar-fondo"
                value={filtros.fondo}
                onChange={set('fondo')}
                className={CAMPO}
              >
                <option value="">Todos</option>
                {nombresFondo.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <Campo label={sinFondos ? 'Tag' : 'Categoría'} htmlFor="buscar-categoria">
            <select
              id="buscar-categoria"
              value={filtros.categoria}
              onChange={set('categoria')}
              className={CAMPO}
            >
              <option value="">{sinFondos ? 'Todos' : 'Todas'}</option>
              {nombresCategoria.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Medio de pago" htmlFor="buscar-medio">
            <select
              id="buscar-medio"
              value={filtros.medioPago}
              onChange={set('medioPago')}
              className={CAMPO}
            >
              {MEDIOS.map(([valor, label]) => (
                <option key={valor} value={valor}>
                  {label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Desde" htmlFor="buscar-desde">
            <input
              id="buscar-desde"
              type="date"
              value={filtros.desde}
              onChange={set('desde')}
              className={CAMPO}
            />
          </Campo>
          <Campo label="Hasta" htmlFor="buscar-hasta">
            <input
              id="buscar-hasta"
              type="date"
              value={filtros.hasta}
              onChange={set('hasta')}
              className={CAMPO}
            />
          </Campo>
          <Campo label="Monto mínimo" htmlFor="buscar-min">
            <input
              id="buscar-min"
              type="number"
              inputMode="decimal"
              min="0"
              value={filtros.montoMin}
              onChange={set('montoMin')}
              className={CAMPO}
            />
          </Campo>
          <Campo label="Monto máximo" htmlFor="buscar-max">
            <input
              id="buscar-max"
              type="number"
              inputMode="decimal"
              min="0"
              value={filtros.montoMax}
              onChange={set('montoMax')}
              className={CAMPO}
            />
          </Campo>
        </div>

        {hayFiltros(filtros) && (
          <button
            type="button"
            onClick={() => setFiltros(FILTROS_VACIOS)}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" /> Limpiar filtros
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          No se pudo buscar: {error.message}
        </p>
      )}

      {isLoading ? (
        <Spinner />
      ) : (
        data && (
          <div className={`space-y-3 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-slate-600">
              <span>
                {data.total === 0
                  ? 'No hay movimientos con esos filtros.'
                  : data.total > data.filas.length
                    ? `Mostrando los ${data.filas.length} más recientes de ${data.total}`
                    : `${data.total} ${data.total === 1 ? 'movimiento' : 'movimientos'}`}
              </span>
              {data.filas.length > 0 && (
                <span>
                  Total: <strong className="text-slate-900">{formatCurrency(sumaVisible)}</strong>
                </span>
              )}
            </div>

            <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
              {data.filas.map((f) => (
                <li key={f.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {f.descripcion}
                      {f.cuota && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-600">
                          cuota {f.cuota}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDate(f.fecha)} ·{' '}
                      {sinFondos ? f.categoria : `${f.fondo} / ${f.categoria}`} ·{' '}
                      {MEDIO_LABEL[f.medioPago] ?? f.medioPago}
                      {f.enDolares && ` · ${f.enDolares}`}
                    </p>
                    {f.periodo && (
                      <Link
                        to={`/mes/${f.periodo}`}
                        className="mt-0.5 inline-block text-xs text-slate-500 underline hover:text-slate-900"
                      >
                        {formatMonthLabel(f.periodo)}
                      </Link>
                    )}
                  </div>
                  <span className="whitespace-nowrap font-semibold text-slate-900">
                    {formatCurrency(f.monto)}
                  </span>
                </li>
              ))}
            </ul>
            {data.total > LIMITE_RESULTADOS && (
              <p className="text-xs text-slate-500">
                Afiná los filtros para ver movimientos más viejos.
              </p>
            )}
          </div>
        )
      )}
    </div>
  )
}
