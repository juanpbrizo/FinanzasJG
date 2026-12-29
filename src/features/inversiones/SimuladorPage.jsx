import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import {
  CAPITALIZACIONES,
  errorDeSimulacion,
  formatProyectado,
  proyectar,
} from '@finanzasjg/core/inversiones/calcular'
import { useDescontarInflacion } from '@finanzasjg/core/inversiones/hooks'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Selector from '../ahorro/components/Selector'
import { ControlInflacion, MensajeError, Plazos } from './components/Controles'
import GraficoProyeccion from './components/GraficoProyeccion'

const VACIA = { capital: '', aporteMensual: '', tna: '', capitalizacion: '6' }
const leer = (o) => ({
  capital: Number(o.capital || 0),
  aporteMensual: Number(o.aporteMensual || 0),
  tna: o.tna === '' ? NaN : Number(o.tna),
  capitalizacion: Number(o.capitalizacion),
})

function Opcion({ titulo, prefijo, datos, simbolo, onCambiar }) {
  const campo = (nombre, label) => (
    <Input
      id={`${prefijo}-${nombre}`}
      type="number"
      inputMode="decimal"
      step="0.01"
      min="0"
      label={label}
      value={datos[nombre]}
      onChange={(e) => onCambiar({ ...datos, [nombre]: e.target.value })}
    />
  )
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 font-semibold text-slate-900">{titulo}</legend>
      {campo('capital', `Capital inicial (${simbolo})`)}
      {campo('aporteMensual', `Aporte por mes (${simbolo})`)}
      {campo('tna', 'TNA (%)')}
      <Selector
        id={`${prefijo}-capitalizacion`}
        label="Cada cuánto se suma el interés"
        value={datos.capitalizacion}
        onChange={(e) => onCambiar({ ...datos, capitalizacion: e.target.value })}
      >
        {CAPITALIZACIONES.map(([meses, texto]) => (
          <option key={meses} value={meses}>
            {texto}
          </option>
        ))}
      </Selector>
    </fieldset>
  )
}

/** Simulador: prueba una inversión, o compara dos, sin mover plata. */
export default function SimuladorPage() {
  const navigate = useNavigate()
  const [moneda, setMoneda] = useState('ARS')
  const [anios, setAnios] = useState(10)
  const [a, setA] = useState(VACIA)
  const [b, setB] = useState(null)
  const inflacion = useDescontarInflacion(moneda)

  const opciones = [
    { clave: 'a', nombre: b ? 'Opción A' : 'Con interés', datos: leer(a) },
    ...(b ? [{ clave: 'b', nombre: 'Opción B', datos: leer(b) }] : []),
  ]
  const sinEmpezar = a.capital === '' && a.aporteMensual === '' && a.tna === ''
  const error = opciones.map((o) => errorDeSimulacion(o.datos)).find(Boolean)
  const curvas = error
    ? null
    : opciones.map((o) => ({ ...o, puntos: proyectar(o.datos, anios, inflacion.anual) }))
  const simbolo = moneda === 'USD' ? 'USD' : '$'

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link to="/inversiones" className="inline-flex items-center gap-1 text-sm text-slate-600">
          <ArrowLeft className="h-4 w-4" />
          Inversiones
        </Link>
        <h1 className="text-2xl font-bold text-slate-900">Simulador</h1>
        <p className="text-sm text-slate-600">
          Probá una inversión antes de empezarla. Nada de esto toca tu plata.
        </p>
      </div>

      <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div className="max-w-xs">
          <Selector
            id="simulador-moneda"
            label="Moneda"
            value={moneda}
            onChange={(e) => setMoneda(e.target.value)}
          >
            <option value="ARS">Pesos</option>
            <option value="USD">Dólares</option>
          </Selector>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Opcion
            titulo={b ? 'Opción A' : 'Tu inversión'}
            prefijo="a"
            datos={a}
            simbolo={simbolo}
            onCambiar={setA}
          />
          {b && (
            <Opcion titulo="Opción B" prefijo="b" datos={b} simbolo={simbolo} onCambiar={setB} />
          )}
        </div>
        <Button size="sm" variant="secondary" onClick={() => setB(b ? null : a)}>
          {b ? 'Quitar la opción B' : 'Comparar con otra'}
        </Button>
      </section>

      <section className="space-y-4 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <Plazos anios={anios} onCambiar={setAnios} />
        <ControlInflacion inflacion={inflacion} />
        {!curvas && sinEmpezar && (
          <p className="text-sm text-slate-600">Completá los datos para ver la curva.</p>
        )}
        {!curvas && !sinEmpezar && <MensajeError>{error}</MensajeError>}
        {curvas && (
          <>
            <GraficoProyeccion curvas={curvas} moneda={moneda} mostrarPuesto={!b} />
            <div className="grid gap-4 sm:grid-cols-2">
              {curvas.map((c) => {
                const fin = c.puntos[anios]
                return (
                  <div key={c.clave} className="space-y-1 rounded-md bg-slate-50 p-4 text-sm">
                    <p className="text-slate-600">
                      {b ? `${c.nombre}, en` : 'En'} {anios} años tendrías
                    </p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatProyectado(moneda, fin.total)}
                    </p>
                    <p className="text-slate-600">
                      {formatProyectado(moneda, fin.puesto)} los ponés vos y{' '}
                      {formatProyectado(moneda, fin.total - fin.puesto)} es lo que rinde.
                    </p>
                    <Button
                      size="sm"
                      className="mt-2"
                      onClick={() =>
                        navigate('/inversiones', { state: { simulada: { ...c.datos, moneda } } })
                      }
                    >
                      Crear esta inversión
                    </Button>
                  </div>
                )
              })}
            </div>
            <p className="text-xs text-slate-500">
              Es una cuenta con una tasa fija, no una promesa: el rendimiento real va a variar.
              {inflacion.activa &&
                ' Los aportes se cuentan siempre por el mismo monto, sin aumentarlos con la inflación.'}
            </p>
          </>
        )}
      </section>
    </div>
  )
}
