import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { FileUp } from 'lucide-react'
import Button from '../../components/ui/Button'
import Spinner from '../../components/ui/Spinner'
import {
  esPeriodoValido,
  formatCurrency,
  formatDate,
  formatMonthLabel,
} from '@finanzasjg/core/formatters'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDelMes } from '@finanzasjg/core/tags/tags'
import { fondosVigentes } from '@finanzasjg/core/presupuesto/estadoFondo'
import { useFondosMensuales, useIngresos, usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { useReglas } from '@finanzasjg/core/reglas/hooks'
import { buscarRegla, categoriaDelMes } from '@finanzasjg/core/reglas/aplicar'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { useImportarMovimientos } from '@finanzasjg/core/importar/hooks'
import {
  armarFilas,
  claveMovimiento,
  detectarColumnas,
  leerCsv,
} from '@finanzasjg/core/importar/tabla'

const SELECT =
  'block w-full rounded-md border-0 px-2 py-2 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300'

/** Los bancos suelen exportar en Latin-1: si no es UTF-8 valido se lee asi. */
async function leerTexto(archivo) {
  const bytes = await archivo.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

async function leerArchivo(archivo) {
  if (/\.xlsx$/i.test(archivo.name)) {
    const { readSheet } = await import('read-excel-file/browser')
    return readSheet(archivo)
  }
  if (/\.xls$/i.test(archivo.name)) {
    throw new Error('Los .xls viejos no se pueden leer: abrilo y guardalo como .xlsx o .csv.')
  }
  return leerCsv(await leerTexto(archivo))
}

function SelectorColumna({ id, etiqueta, valor, encabezados, onCambio, opcional }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">
        {etiqueta}
      </label>
      <select
        id={id}
        className={SELECT}
        value={valor ?? ''}
        onChange={(e) => onCambio(e.target.value === '' ? null : Number(e.target.value))}
      >
        {opcional && <option value="">(ninguna)</option>}
        {encabezados.map((h, i) => (
          <option key={i} value={i}>
            {String(h || `Columna ${i + 1}`)}
          </option>
        ))}
      </select>
    </div>
  )
}

/** F6: importar movimientos desde el CSV o Excel del banco o de la tarjeta. */
export default function ImportarPage() {
  const { periodo } = useParams()
  const { data: periodoData, isLoading } = usePeriodo(periodo)
  const { data: fondos } = useFondosMensuales(periodoData?.id)
  const sinFondos = useSinFondos()
  const { data: ingresosMes } = useIngresos(periodoData?.id)
  const { data: reglas } = useReglas()
  const { data: cuentas } = useSaldosCuentas()
  const { data: tarjetas } = useTarjetas()
  const importar = useImportarMovimientos()

  const [archivo, setArchivo] = useState(null)
  const [tabla, setTabla] = useState(null)
  const [columnas, setColumnas] = useState(null)
  const [error, setError] = useState(null)
  const [origen, setOrigen] = useState('banco')
  const [cuentaId, setCuentaId] = useState('')
  const [tarjetaId, setTarjetaId] = useState('')
  const [cambios, setCambios] = useState({})
  const [resultado, setResultado] = useState(null)

  // Lo ya cargado en el mes, para no duplicar.
  const existentes = useMemo(() => {
    const claves = new Set()
    for (const f of fondos ?? [])
      for (const c of f.categorias_mensuales ?? [])
        for (const m of c.movimientos ?? [])
          claves.add(
            claveMovimiento({
              fecha: m.fecha_transaccion,
              monto: m.monto,
              descripcion: m.descripcion,
            }),
          )
    for (const i of ingresosMes ?? []) claves.add(claveMovimiento(i))
    return claves
  }, [fondos, ingresosMes])

  const { filas, descartadas } = useMemo(() => {
    if (!tabla || !columnas) return { filas: [], descartadas: 0 }
    const r = armarFilas(tabla, columnas, origen === 'banco')
    return {
      descartadas: r.descartadas,
      filas: r.filas.map((f) => {
        const duplicado = existentes.has(claveMovimiento(f))
        const otroMes = f.fecha.slice(0, 7) !== periodo.slice(0, 7)
        const regla = f.tipo === 'gasto' ? buscarRegla(f.descripcion, reglas ?? []) : null
        const destino = regla ? categoriaDelMes(fondos, regla.categoria_plantilla_id) : null
        // Un resumen de tarjeta trae compras del mes anterior: se proponen igual.
        const incluirPorDefecto =
          f.tipo === 'gasto' && !duplicado && (origen === 'tarjeta' || !otroMes)
        const c = cambios[f.fila] ?? {}
        return {
          ...f,
          duplicado,
          otroMes,
          incluir: c.incluir ?? incluirPorDefecto,
          categoria: c.categoria ?? destino?.categoria_mensual_id ?? '',
        }
      }),
    }
  }, [tabla, columnas, origen, existentes, periodo, reglas, fondos, cambios])

  if (!esPeriodoValido(periodo)) return <Navigate to="/" replace />
  if (isLoading) return <Spinner />
  if (!periodoData) {
    return (
      <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
        Primero armá {formatMonthLabel(periodo)} desde la{' '}
        <Link to={`/mes/${periodo}`} className="underline">
          pantalla del mes
        </Link>
        .
      </p>
    )
  }
  if (periodoData.estado === 'cerrado') {
    return <p className="text-sm text-slate-600">El mes está cerrado: no se puede importar.</p>
  }

  const elegirArchivo = async (e) => {
    const f = e.target.files?.[0]
    setError(null)
    setResultado(null)
    setCambios({})
    setTabla(null)
    setColumnas(null)
    if (!f) return
    setArchivo(f.name)
    try {
      const t = await leerArchivo(f)
      const col = detectarColumnas(t)
      setTabla(t)
      setColumnas(
        col ?? {
          filaEncabezado: 0,
          fecha: 0,
          descripcion: 1,
          monto: 2,
          debito: null,
          credito: null,
        },
      )
      if (!col) {
        setError('No reconocí las columnas: elegilas abajo.')
      }
    } catch (err) {
      setError(err.message)
    }
  }

  const cambiar = (fila, dato) => setCambios((c) => ({ ...c, [fila]: { ...c[fila], ...dato } }))
  const elegidas = filas.filter((f) => f.incluir)
  const sinCategoria = elegidas.filter((f) => f.tipo === 'gasto' && !f.categoria).length
  const total = elegidas.filter((f) => f.tipo === 'gasto').reduce((s, f) => s + f.monto, 0)
  const cuentasPesos = (cuentas ?? []).filter((c) => c.activa && c.moneda === 'ARS')

  const guardar = () => {
    setError(null)
    const medio = origen === 'tarjeta' ? 'credito' : 'debito'
    importar.mutate(
      {
        gastos: elegidas
          .filter((f) => f.tipo === 'gasto')
          .map((f) => ({
            categoria_mensual_id: f.categoria,
            descripcion: f.descripcion,
            monto: f.monto,
            fecha_transaccion: f.fecha,
            medio_pago: medio,
            cuenta_id: origen === 'banco' ? cuentaId || null : null,
            tarjeta_id: origen === 'tarjeta' ? tarjetaId || null : null,
          })),
        ingresos: elegidas
          .filter((f) => f.tipo === 'ingreso')
          .map((f) => ({
            periodo_id: periodoData.id,
            descripcion: f.descripcion,
            monto: f.monto,
            fecha: f.fecha,
            cuenta_id: origen === 'banco' ? cuentaId || null : null,
          })),
      },
      {
        onSuccess: (r) => {
          setResultado(r)
          setTabla(null)
          setColumnas(null)
          setArchivo(null)
          setCambios({})
        },
        onError: (err) => setError(err.message),
      },
    )
  }

  const encabezados = tabla && columnas ? (tabla[columnas.filaEncabezado] ?? []) : []

  return (
    <div className="space-y-6 pb-24 sm:pb-20">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Importar movimientos</h1>
        <p className="mt-1 text-sm text-slate-600">
          Al mes de {formatMonthLabel(periodo)}.{' '}
          <Link to={`/mes/${periodo}`} className="underline">
            Volver al mes
          </Link>
        </p>
      </div>

      {resultado && (
        <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
          Listo: se importaron {resultado.gastos} gastos y {resultado.ingresos} ingresos.{' '}
          <Link to={`/mes/${periodo}`} className="underline">
            Ver el mes
          </Link>
        </p>
      )}

      <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="radio"
              name="origen"
              checked={origen === 'banco'}
              onChange={() => setOrigen('banco')}
            />
            Extracto del banco o billetera (los gastos vienen en negativo)
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="radio"
              name="origen"
              checked={origen === 'tarjeta'}
              onChange={() => setOrigen('tarjeta')}
            />
            Resumen de tarjeta (los gastos vienen en positivo)
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-slate-300 p-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <FileUp className="h-5 w-5" />
            {archivo ?? 'Elegir archivo CSV o Excel (.xlsx)'}
            <input
              type="file"
              accept=".csv,.txt,.xlsx,.xls,text/csv"
              className="sr-only"
              onChange={elegirArchivo}
              aria-label="Archivo a importar"
            />
          </label>
          {origen === 'banco' ? (
            cuentasPesos.length > 0 && (
              <div>
                <label
                  htmlFor="importar-cuenta"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Cuenta
                </label>
                <select
                  id="importar-cuenta"
                  className={SELECT}
                  value={cuentaId}
                  onChange={(e) => setCuentaId(e.target.value)}
                >
                  <option value="">Sin cuenta</option>
                  {cuentasPesos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            <div>
              <label
                htmlFor="importar-tarjeta"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Tarjeta
              </label>
              <select
                id="importar-tarjeta"
                className={SELECT}
                value={tarjetaId}
                onChange={(e) => setTarjetaId(e.target.value)}
              >
                <option value="">Sin elegir</option>
                {(tarjetas ?? [])
                  .filter((t) => t.activa)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>
        {origen === 'tarjeta' && (
          <p className="text-xs text-slate-500">
            Las cuotas de compras que ya cargaste en Tarjetas se cobran solas: destildalas para no
            duplicarlas.
          </p>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}

        {columnas && (
          <div className="grid gap-3 sm:grid-cols-5">
            <SelectorColumna
              id="col-fecha"
              etiqueta="Fecha"
              valor={columnas.fecha}
              encabezados={encabezados}
              onCambio={(v) => setColumnas((c) => ({ ...c, fecha: v }))}
            />
            <SelectorColumna
              id="col-descripcion"
              etiqueta="Descripción"
              valor={columnas.descripcion}
              encabezados={encabezados}
              onCambio={(v) => setColumnas((c) => ({ ...c, descripcion: v }))}
            />
            <SelectorColumna
              id="col-monto"
              etiqueta="Importe"
              opcional
              valor={columnas.monto}
              encabezados={encabezados}
              onCambio={(v) => setColumnas((c) => ({ ...c, monto: v }))}
            />
            <SelectorColumna
              id="col-debito"
              etiqueta="Débito"
              opcional
              valor={columnas.debito}
              encabezados={encabezados}
              onCambio={(v) => setColumnas((c) => ({ ...c, debito: v }))}
            />
            <SelectorColumna
              id="col-credito"
              etiqueta="Crédito"
              opcional
              valor={columnas.credito}
              encabezados={encabezados}
              onCambio={(v) => setColumnas((c) => ({ ...c, credito: v }))}
            />
          </div>
        )}
      </section>

      {tabla && (
        <section className="space-y-3">
          <p className="text-sm text-slate-600">
            {filas.length} movimientos leídos
            {descartadas ? `, ${descartadas} filas sin fecha o importe ignoradas` : ''}. La
            categoría sale de tus reglas; los ya cargados y los de otro mes vienen destildados.
          </p>
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 text-left text-slate-600">
                <tr>
                  <th className="p-2">
                    <span className="sr-only">Importar</span>
                  </th>
                  <th className="p-2">Fecha</th>
                  <th className="p-2">Descripción</th>
                  <th className="p-2 text-right">Importe</th>
                  <th className="p-2">{sinFondos ? 'Tag' : 'Categoría'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((f) => (
                  <tr key={f.fila} className={f.incluir ? '' : 'text-slate-400'}>
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={f.incluir}
                        onChange={(e) => cambiar(f.fila, { incluir: e.target.checked })}
                        aria-label={`Importar ${f.descripcion}`}
                      />
                    </td>
                    <td className="whitespace-nowrap p-2">{formatDate(f.fecha)}</td>
                    <td className="p-2">
                      {f.descripcion}
                      {f.duplicado && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs text-amber-900">
                          ya cargado
                        </span>
                      )}
                      {f.otroMes && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 text-xs text-slate-600">
                          otro mes
                        </span>
                      )}
                    </td>
                    <td
                      className={`whitespace-nowrap p-2 text-right ${f.tipo === 'ingreso' ? 'text-emerald-700' : ''}`}
                    >
                      {f.tipo === 'ingreso' ? '+' : ''}
                      {formatCurrency(f.monto)}
                    </td>
                    <td className="min-w-[12rem] p-2">
                      {f.tipo === 'ingreso' ? (
                        <span className="text-xs text-slate-500">Ingreso del mes</span>
                      ) : (
                        <select
                          className={SELECT}
                          value={f.categoria}
                          onChange={(e) =>
                            cambiar(f.fila, { categoria: e.target.value, incluir: true })
                          }
                          aria-label={`${sinFondos ? 'Tag' : 'Categoría'} de ${f.descripcion}`}
                        >
                          <option value="">Elegí…</option>
                          {sinFondos &&
                            tagsDelMes(fondos, f.categoria).map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.etiqueta}
                              </option>
                            ))}
                          {(sinFondos ? [] : fondosVigentes(fondos)).map((fondo) => (
                            <optgroup key={fondo.id} label={fondo.nombre}>
                              {(fondo.categorias_mensuales ?? []).map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.nombre}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-700">
              {elegidas.length} elegidos · gastos por {formatCurrency(total)}
              {sinCategoria > 0 && (
                <span className="ml-2 text-red-700">
                  ·{' '}
                  {sinCategoria === 1
                    ? `falta 1 ${sinFondos ? 'tag' : 'categoría'}`
                    : `faltan ${sinCategoria} ${sinFondos ? 'tags' : 'categorías'}`}
                </span>
              )}
            </p>
            <Button
              onClick={guardar}
              disabled={!elegidas.length || sinCategoria > 0 || importar.isPending}
            >
              {importar.isPending ? 'Importando...' : `Importar ${elegidas.length}`}
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
