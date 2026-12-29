import { useState } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Modal from './ui/Modal'
import Toast from './ui/Toast'
import PagarDeuda from '../features/deudas/components/PagarDeuda'
import MoverPlataFrasco from '../features/ahorro/components/MoverPlataFrasco'
import MoverPlataInversion from '../features/inversiones/components/MoverPlataInversion'
import CreateGastoModal from '../features/presupuesto/components/CreateGastoModal'
import CreateIngresoModal from '../features/presupuesto/components/CreateIngresoModal'
import CompraCuotasForm from '../features/tarjetas/components/CompraCuotasForm'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { useInversiones } from '@finanzasjg/core/inversiones/hooks'
import {
  useCrearGasto,
  useCrearIngreso,
  useFondosMensuales,
  useFondosPlantilla,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { fondosVigentes } from '@finanzasjg/core/presupuesto/estadoFondo'
import { useRegistrarCompraCuotas, useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { esPeriodoValido, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { leerUltimoGasto, resolverUltimoGasto } from '../lib/preferencias'

/** Qué se carga: va arriba de cada formulario del "+". */
function SelectorTipo({ tipo, opciones, onElegir }) {
  return (
    <div
      role="radiogroup"
      aria-label="Qué querés cargar"
      className="mb-4 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1"
    >
      {opciones.map(([valor, texto]) => (
        <button
          key={valor}
          type="button"
          role="radio"
          aria-checked={tipo === valor}
          onClick={() => onElegir(valor)}
          className={`grow whitespace-nowrap rounded-md px-2 py-2 text-sm font-medium ${
            tipo === valor ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}

function CompraEnCuotas({ onListo }) {
  const { data: tarjetas } = useTarjetas()
  const { data: fondosPlantilla } = useFondosPlantilla()
  const registrar = useRegistrarCompraCuotas()
  return (
    <CompraCuotasForm
      tarjetas={tarjetas}
      fondosPlantilla={fondosPlantilla}
      onSubmit={async (compra) => {
        await registrar.mutateAsync(compra)
        onListo('Compra en cuotas registrada')
      }}
      isLoading={registrar.isPending}
    />
  )
}

/**
 * Boton "+" para cargar un gasto, un ingreso, una compra en cuotas, el pago de
 * una deuda o plata en un frasco o una inversion desde cualquier pantalla. Abre en gasto, que es lo mas usado.
 * En la pantalla de un mes usa ese mes; en el resto, el mes en curso.
 * Propone el ultimo fondo, categoria y medio de pago usados.
 */
export default function GastoRapidoButton() {
  const matchMes = useMatch('/mes/:periodo')
  const periodoRuta = matchMes?.params.periodo
  const periodo = esPeriodoValido(periodoRuta) ? periodoRuta : periodoActual()

  // null = cerrado.
  const [tipo, setTipo] = useState(null)
  const [aperturas, setAperturas] = useState(0)
  const [toast, setToast] = useState(null)

  const { data: periodoData, isLoading: cargandoPeriodo } = usePeriodo(periodo)
  const { data: todosLosFondos } = useFondosMensuales(periodoData?.id)
  const { data: frascos } = useFrascos()
  const { data: deudas } = useDeudas()
  const { data: inversiones } = useInversiones()
  const crearGasto = useCrearGasto()
  const crearIngreso = useCrearIngreso()

  const fondos = fondosVigentes(todosLosFondos)
  const cerrado = periodoData?.estado === 'cerrado'

  const abrir = () => {
    setAperturas((n) => n + 1)
    setTipo('gasto')
  }
  const cerrar = () => setTipo(null)
  const listo = (message) => {
    cerrar()
    setToast({ variant: 'success', message })
  }

  /** Guarda y avisa; devuelve false si fallo, para que el formulario no se limpie. */
  const guardar = async (accion, exito, fallo) => {
    try {
      await accion()
      listo(exito)
      return true
    } catch (error) {
      setToast({ variant: 'error', message: error?.message ?? fallo })
      return false
    }
  }

  const selector = (
    <SelectorTipo
      tipo={tipo}
      onElegir={setTipo}
      opciones={[
        ['gasto', 'Gasto'],
        ['ingreso', 'Ingreso'],
        ['cuotas', 'En cuotas'],
        ...(deudas?.some((d) => d.saldo > 0) ? [['deuda', 'Abonar deuda']] : []),
        ...(frascos?.length ? [['frasco', 'Ahorro']] : []),
        ...(inversiones?.length ? [['inversion', 'Invertir']] : []),
      ]}
    />
  )

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        disabled={cargandoPeriodo || cerrado}
        aria-label="Cargar gasto"
        title={
          cerrado
            ? 'El mes está cerrado'
            : 'Cargar gasto, ingreso, cuotas, abono a una deuda, ahorro o inversión'
        }
        className="fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-50 sm:bottom-6 sm:right-6"
      >
        <Plus className="h-6 w-6" />
      </button>

      {tipo && !periodoData && (
        <Modal isOpen onClose={cerrar} title="Mes sin inicializar">
          <p className="text-sm text-slate-600">
            {formatMonthLabel(periodo)} todavía no está inicializado. Inicializalo para poder cargar
            gastos.
          </p>
          <Link
            to={`/mes/${periodo}`}
            onClick={cerrar}
            className="mt-4 inline-flex rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Ir al mes
          </Link>
        </Modal>
      )}

      {periodoData && (
        <>
          <CreateGastoModal
            key={`gasto-${periodoData.id}-${aperturas}`}
            isOpen={tipo === 'gasto'}
            onClose={cerrar}
            onSubmit={(gasto) =>
              guardar(
                () => crearGasto.mutateAsync(gasto),
                'Gasto registrado',
                'No se pudo registrar el gasto',
              )
            }
            fondos={fondos}
            periodoId={periodoData.id}
            isLoading={crearGasto.isPending}
            defaults={resolverUltimoGasto(fondos, leerUltimoGasto())}
            cabecera={selector}
          />
          <CreateIngresoModal
            key={`ingreso-${periodoData.id}-${aperturas}`}
            isOpen={tipo === 'ingreso'}
            onClose={cerrar}
            onSubmit={(ingreso) =>
              guardar(
                () => crearIngreso.mutateAsync({ periodo_id: periodoData.id, ...ingreso }),
                'Ingreso registrado',
                'No se pudo registrar el ingreso',
              )
            }
            isLoading={crearIngreso.isPending}
            cabecera={selector}
          />
          <Modal isOpen={tipo === 'cuotas'} onClose={cerrar} title="Registrar Compra en Cuotas">
            {selector}
            <CompraEnCuotas onListo={listo} />
          </Modal>
          <Modal isOpen={tipo === 'deuda'} onClose={cerrar} title="Abonar a una deuda">
            {selector}
            <PagarDeuda periodoId={periodoData.id} onListo={listo} onCancelar={cerrar} />
          </Modal>
          <Modal isOpen={tipo === 'frasco'} onClose={cerrar} title="Guardar en un frasco">
            {selector}
            <MoverPlataFrasco
              periodoId={periodoData.id}
              sentido="guardar"
              onListo={listo}
              onCancelar={cerrar}
            />
          </Modal>
          <Modal isOpen={tipo === 'inversion'} onClose={cerrar} title="Invertir">
            {selector}
            <MoverPlataInversion
              periodoId={periodoData.id}
              sentido="invertir"
              onListo={listo}
              onCancelar={cerrar}
            />
          </Modal>
        </>
      )}

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </>
  )
}
