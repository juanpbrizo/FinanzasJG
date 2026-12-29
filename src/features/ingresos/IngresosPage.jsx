import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { DOLARES_SALARIO } from '@finanzasjg/core/ingresos/dolarMensual'
import { formatCambio, formatPorcentaje, fraseResultado } from '@finanzasjg/core/ingresos/evolucion'
import { useEvolucionIngresos } from '@finanzasjg/core/ingresos/hooks'
import { formatUsd, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import Spinner from '../../components/ui/Spinner'
import Grafico from './components/Grafico'
import SalariosAnteriores from './components/SalariosAnteriores'

const RANGOS = [
  [12, '12 meses'],
  [24, '24 meses'],
  [null, 'Todo'],
]
const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })
const ejePesos = (n) => `$ ${compacto.format(n)}`
const pesos = (n) => (n == null ? '—' : formatCurrency(n))
const dolares = (n) => (n == null ? '—' : formatUsd(n))

function Opciones({ etiqueta, opciones, valor, onCambio }) {
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className="flex rounded-md text-sm ring-1 ring-slate-300"
    >
      {opciones.map(([v, texto]) => (
        <button
          key={texto}
          type="button"
          aria-pressed={valor === v}
          onClick={() => onCambio(v)}
          className={`px-3 py-1.5 first:rounded-l-md last:rounded-r-md ${
            valor === v ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}

function Seccion({ titulo, detalle, children }) {
  return (
    <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{titulo}</h2>
        {detalle && <p className="text-sm text-slate-600">{detalle}</p>}
      </div>
      {children}
    </section>
  )
}

function Tabla({ columnas, filas }) {
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-600">
            {columnas.map((c, i) => (
              <th
                key={c}
                scope="col"
                className={`whitespace-nowrap px-2 py-2 font-medium ${i ? 'text-right' : 'text-left'}`}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map(([mes, ...celdas]) => (
            <tr key={mes} className="border-b border-slate-100">
              <th
                scope="row"
                className="whitespace-nowrap px-2 py-2 text-left font-normal text-slate-700"
              >
                {mes}
              </th>
              {celdas.map((celda, i) => (
                <td
                  key={i}
                  className="whitespace-nowrap px-2 py-2 text-right tabular-nums text-slate-900"
                >
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Dato({ titulo, valor, detalle }) {
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <p className="text-sm text-slate-600">{titulo}</p>
      <p className="text-xl font-bold text-slate-900">{valor}</p>
      {detalle && <p className="text-xs text-slate-500">{detalle}</p>}
    </div>
  )
}

const Nota = ({ children }) => (
  <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">{children}</p>
)

export default function IngresosPage() {
  const [rango, setRango] = useState(12)
  const [tipoDolar, setTipoDolar] = useState('mep')
  const { calculo, cargando, error, inflacion, dolar } = useEvolucionIngresos(rango, tipoDolar)

  if (cargando) return <Spinner />
  if (error || !calculo) {
    return (
      <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
        No se pudo cargar la evolución: {error?.message}
      </p>
    )
  }

  const { todos, meses, cambios, contraInflacion, contraGastos } = calculo
  const conSalario = meses.filter((m) => m.salario !== null || m.salarioUsd !== null)
  const ultimo = conSalario.at(-1)
  const conExtras = meses.filter((m) => m.extras !== null)
  const totalExtras = conExtras.reduce((s, m) => s + m.extras, 0)
  const reales = new Map(contraInflacion?.filas.map((f) => [f.periodo, f]))
  const nombreDolar = NOMBRE_COTIZACION[tipoDolar]
  const primerMes = todos.find((m) => m.salario !== null || m.salarioUsd !== null)?.periodo

  return (
    <div className="graficos-ingresos space-y-6">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold text-slate-900">Ingresos y salario</h1>
        <div className="flex flex-wrap gap-3">
          <Opciones etiqueta="Período" opciones={RANGOS} valor={rango} onCambio={setRango} />
          <Opciones
            etiqueta="Dólar"
            opciones={DOLARES_SALARIO.map((t) => [t, NOMBRE_COTIZACION[t]])}
            valor={tipoDolar}
            onCambio={setTipoDolar}
          />
        </div>
      </div>

      {!ultimo ? (
        <Seccion titulo="Todavía no hay un salario cargado">
          <p className="text-sm text-slate-600">
            Cargá tu salario como ingreso fijo en{' '}
            <Link to={`/mes/${periodoActual()}`} className="underline">
              el mes
            </Link>
            , o sumá abajo lo que cobrabas antes.
          </p>
        </Seccion>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Dato
              titulo="Tu salario"
              valor={pesos(ultimo.salario)}
              detalle={formatMonthLabel(ultimo.periodo)}
            />
            <Dato
              titulo="En dólares"
              valor={dolares(ultimo.salarioUsd)}
              detalle={`Dólar ${nombreDolar}, promedio del mes`}
            />
            <Dato
              titulo="Contra la inflación"
              valor={contraInflacion ? formatCambio(contraInflacion.diferencia) : '—'}
              detalle={
                contraInflacion
                  ? `Desde ${formatMonthLabel(contraInflacion.desde)}`
                  : 'Faltan datos'
              }
            />
            <Dato
              titulo="Contra tus gastos"
              valor={contraGastos ? formatCambio(contraGastos.diferencia) : '—'}
              detalle={
                contraGastos ? `Desde ${formatMonthLabel(contraGastos.desde)}` : 'Faltan datos'
              }
            />
          </div>

          <Seccion
            titulo={
              contraInflacion
                ? fraseResultado(contraInflacion, 'la inflación')
                : 'Tu salario contra la inflación'
            }
            detalle={
              contraInflacion &&
              `Desde ${formatMonthLabel(contraInflacion.desde)} tu salario cambió ${formatCambio(contraInflacion.subioSalario)} y la inflación fue ${formatPorcentaje(contraInflacion.subioInflacion)}.`
            }
          >
            {contraInflacion ? (
              <>
                <Grafico
                  titulo="Tu salario contra la inflación"
                  datos={contraInflacion.filas}
                  series={[
                    { clave: 'salario', nombre: 'Tu salario', color: 'var(--serie-salario)' },
                    {
                      clave: 'paraEmpatar',
                      nombre: 'Lo que necesitabas para empatar',
                      color: 'var(--serie-inflacion)',
                    },
                  ]}
                  formato={formatCurrency}
                  formatoEje={ejePesos}
                />
                <p className="text-xs text-slate-500">
                  IPC del INDEC, vía{' '}
                  <a
                    href="https://argentinadatos.com"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    ArgentinaDatos
                  </a>
                  .
                  {contraInflacion.estimados.length > 0 &&
                    ` Sin publicar todavía: ${contraInflacion.estimados.map((m) => formatMonthLabel(`${m}-01`)).join(', ')}. Se estima con la última inflación.`}
                </p>
              </>
            ) : (
              <Nota>
                {inflacion.cargando
                  ? 'Buscando la inflación del INDEC...'
                  : inflacion.fallo
                    ? 'No se pudo bajar la inflación del INDEC. Probá de nuevo más tarde.'
                    : 'Hacen falta al menos dos meses con salario. Podés cargar los anteriores abajo.'}
              </Nota>
            )}
          </Seccion>

          <Seccion
            titulo={
              contraGastos
                ? fraseResultado(contraGastos, 'tus gastos')
                : 'Tu salario contra tus gastos'
            }
            detalle={
              contraGastos &&
              `Desde ${formatMonthLabel(contraGastos.desde)} tu salario cambió ${formatCambio(contraGastos.subioSalario)} y lo que gastás ${formatCambio(contraGastos.subioGastos)}.`
            }
          >
            {contraGastos ? (
              <>
                <Grafico
                  titulo="Cuánto subieron tu salario y tus gastos"
                  datos={contraGastos.filas}
                  series={[
                    { clave: 'subioSalario', nombre: 'Tu salario', color: 'var(--serie-salario)' },
                    { clave: 'subioGastos', nombre: 'Tus gastos', color: 'var(--serie-gastos)' },
                  ]}
                  formato={formatCambio}
                  formatoEje={(n) => `${compacto.format(n)} %`}
                />
                <p className="text-xs text-slate-500">
                  Los dos son promedios de 3 meses, sin contar el mes en curso. No distingue si algo
                  aumentó de precio o si compraste más.
                </p>
              </>
            ) : (
              <Nota>Hacen falta 4 meses seguidos y terminados, con salario y gastos cargados.</Nota>
            )}
          </Seccion>

          <Seccion
            titulo="Tu salario en dólares"
            detalle={`Dólar ${nombreDolar}, promedio de cada mes.`}
          >
            {conSalario.some((m) => m.salarioUsd !== null) ? (
              <Grafico
                titulo="Tu salario en dólares"
                datos={conSalario}
                series={[
                  { clave: 'salarioUsd', nombre: 'Tu salario', color: 'var(--serie-salario)' },
                ]}
                formato={formatUsd}
                formatoEje={(n) => compacto.format(n)}
              />
            ) : (
              <Nota>
                {dolar.cargando
                  ? 'Buscando las cotizaciones...'
                  : 'No hay cotizaciones para estos meses. Probá con otro dólar o más tarde.'}
              </Nota>
            )}
          </Seccion>

          <Seccion titulo="Tu salario mes a mes">
            <Tabla
              columnas={[
                'Mes',
                'Salario',
                'Cambio',
                'En dólares',
                'En pesos de hoy',
                'Contra inflación',
              ]}
              filas={[...conSalario].reverse().map((m) => {
                const real = reales.get(m.periodo)
                const cambio = cambios[m.periodo]
                return [
                  formatMonthLabel(m.periodo),
                  pesos(m.salario),
                  cambio == null ? '—' : formatCambio(cambio),
                  dolares(m.salarioUsd),
                  pesos(real?.enPesosDeHoy),
                  real ? formatCambio(real.diferencia) : '—',
                ]
              })}
            />
          </Seccion>
        </>
      )}

      {conExtras.length > 0 && (
        <Seccion
          titulo="Tus ingresos extra"
          detalle={
            totalExtras > 0
              ? `${formatCurrency(totalExtras)} en total, ${formatCurrency(totalExtras / conExtras.length)} por mes en promedio.`
              : 'No cargaste extras en estos meses. Aguinaldo, bonos y trabajos sueltos van como ingreso variable.'
          }
        >
          {totalExtras > 0 && (
            <>
              <Grafico
                titulo="Ingresos extra por mes"
                datos={conExtras}
                series={[{ clave: 'extras', nombre: 'Extras', color: 'var(--serie-extras)' }]}
                formato={formatCurrency}
                formatoEje={ejePesos}
                barras
              />
              <Tabla
                columnas={['Mes', 'Extras', 'En dólares']}
                filas={[...conExtras]
                  .reverse()
                  .filter((m) => m.extras > 0)
                  .map((m) => [formatMonthLabel(m.periodo), pesos(m.extras), dolares(m.extrasUsd)])}
              />
            </>
          )}
        </Seccion>
      )}

      <SalariosAnteriores
        key={primerMes}
        primerMes={primerMes}
        conSalario={todos
          .filter((m) => m.salario !== null && !m.soloHistoria)
          .map((m) => m.periodo)}
      />
    </div>
  )
}
