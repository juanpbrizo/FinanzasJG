import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { History, Plus, RefreshCw, Upload } from 'lucide-react'
import { esPeriodoValido, periodoActual } from '@finanzasjg/core/formatters'
import Spinner from '../../components/ui/Spinner'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import Toast from '../../components/ui/Toast'
import { useConfirm } from '../../components/ui/confirmContext'
import PeriodSelector from './components/PeriodSelector'
import EmptyState from './components/EmptyState'
import InitializeModal from './components/InitializeModal'
import SummaryCards from './components/SummaryCards'
import FondosList from './components/FondosList'
import AportesPendientes from '../ahorro/components/AportesPendientes'
import MoverPlataFrasco from '../ahorro/components/MoverPlataFrasco'
import PagarDeuda from '../deudas/components/PagarDeuda'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import AportesPendientesInversion from '../inversiones/components/AportesPendientesInversion'
import MoverPlataInversion from '../inversiones/components/MoverPlataInversion'
import CreateGastoModal from './components/CreateGastoModal'
import DetalleGastosModal from './components/DetalleGastosModal'
import { useEditarIngresoFijo } from '@finanzasjg/core/ingresos/hooks'
import CreateIngresoModal from './components/CreateIngresoModal'
import IngresosDelMesPanel from './components/IngresosDelMesPanel'
import DineroSinAsignarWidget from './components/DineroSinAsignarWidget'
import HistorialTransferenciasDrawer from './components/HistorialTransferenciasDrawer'
import TransferenciaFondosModal from './components/TransferenciaFondosModal'
import BotonCerrarPeriodo from './components/BotonCerrarPeriodo'
import AvisoCargosSinCategoria from './components/AvisoCargosSinCategoria'
import AvisoPresupuesto from './components/AvisoPresupuesto'
import AnalisisMes from './components/AnalisisMes'
import GastoPorTag from '../../components/GastoPorTag'
import { cuentasDelMes } from '@finanzasjg/core/presupuesto/cuentasDelMes'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { gastosDelMes } from '@finanzasjg/core/tags/tags'
import { useFondosPorConvertir, useFrascos } from '@finanzasjg/core/frascos/hooks'
import { useFondosInversionPorConvertir } from '@finanzasjg/core/inversiones/hooks'
import { fondosVigentes } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  usePeriodo,
  useResumenPeriodo,
  useFondosMensuales,
  useIngresos,
  useMutateInicializarPeriodo,
  useSincronizarFondos,
  useActualizarFondoMensual,
  useCrearGasto,
  useActualizarGasto,
  useEliminarGasto,
  useCrearIngreso,
  useActualizarIngreso,
  useEliminarIngreso,
} from '@finanzasjg/core/presupuesto/hooks'

export default function MesPage() {
  const confirm = useConfirm()
  const sinFondos = useSinFondos()
  const { periodo } = useParams()
  const [showInitModal, setShowInitModal] = useState(false)
  const [showGastoModal, setShowGastoModal] = useState(false)
  const [showIngresoModal, setShowIngresoModal] = useState(false)
  const [showHistorial, setShowHistorial] = useState(false)
  const [editingIngreso, setEditingIngreso] = useState(null)
  const [editingGasto, setEditingGasto] = useState(null)
  const [fondoDetalleId, setFondoDetalleId] = useState(null)
  // Sin fondos: null = cerrado; si no, { clave, nombre } del tag, o {} para todos.
  const [tagDetalle, setTagDetalle] = useState(null)
  // null = cerrado; si no, el fondo que recibe la plata ('' para elegirlo).
  const [pasarPlataA, setPasarPlataA] = useState(null)
  // null = cerrado; si no, { frascoId, monto } del frasco que recibe la plata.
  const [guardarEn, setGuardarEn] = useState(null)
  const [deudaAPagar, setDeudaAPagar] = useState(null)
  const { data: deudas } = useDeudas()
  // null = cerrado; si no, { inversionId, monto } del aporte pendiente.
  const [invertirEn, setInvertirEn] = useState(null)
  const [toast, setToast] = useState(null)

  // Hooks SIEMPRE llamados, independientemente de validaciones.
  const { data: periodoData, isLoading: periodoLoading, error: periodoError } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos, isLoading: fondosLoading } = useFondosMensuales(periodoData?.id)
  const { data: ingresos, isLoading: ingresosLoading } = useIngresos(periodoData?.id)
  const { data: frascos } = useFrascos()
  const { data: porConvertir } = useFondosPorConvertir()
  const { data: inversionesPorConvertir } = useFondosInversionPorConvertir()
  const inicializar = useMutateInicializarPeriodo()
  const sincronizarFondos = useSincronizarFondos()
  const actualizarFondo = useActualizarFondoMensual()
  const crearGasto = useCrearGasto()
  const actualizarGasto = useActualizarGasto()
  const eliminarGasto = useEliminarGasto()
  const crearIngreso = useCrearIngreso()
  const actualizarIngreso = useActualizarIngreso()
  const eliminarIngreso = useEliminarIngreso()
  const editarIngresoFijo = useEditarIngresoFijo()

  if (!esPeriodoValido(periodo)) {
    return <Navigate to={`/mes/${periodoActual()}`} replace />
  }

  const estaCerrado = periodoData?.estado === 'cerrado'
  // Se deriva del listado para que el detalle se refresque tras editar/eliminar.
  const fondoDetalle = fondos?.find((f) => f.id === fondoDetalleId) ?? null

  const libre = cuentasDelMes(resumen).sinAsignar

  const handleInitialize = async () => {
    try {
      await inicializar.mutateAsync(periodo)
      setShowInitModal(false)
    } catch (error) {
      console.error('Error al inicializar:', error?.message, error)
    }
  }

  const handleCrearGasto = async (gastoData) => {
    if (estaCerrado) {
      setToast({
        variant: 'error',
        message: 'El período está cerrado: no se pueden registrar nuevos gastos.',
      })
      return false
    }

    try {
      await crearGasto.mutateAsync(gastoData)
      setShowGastoModal(false)
      setToast({ variant: 'success', message: 'Gasto registrado correctamente' })
      return true
    } catch (error) {
      console.error('Error al crear gasto:', {
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
        code: error?.code,
      })

      const esPermiso = error?.code === '42501' || error?.status === 403
      setToast({
        variant: 'error',
        message: esPermiso
          ? 'No tenés permiso para registrar este gasto. Verificá que el período te pertenezca y no esté cerrado.'
          : (error?.message ?? 'No se pudo registrar el gasto'),
      })
      return false
    }
  }

  const handleActualizarGasto = async (gastoData) => {
    if (estaCerrado) {
      setToast({
        variant: 'error',
        message: 'El período está cerrado: no se pueden editar gastos.',
      })
      return false
    }

    try {
      await actualizarGasto.mutateAsync({ movimientoId: editingGasto.id, payload: gastoData })
      setShowGastoModal(false)
      setEditingGasto(null)
      setToast({ variant: 'success', message: 'Gasto actualizado correctamente' })
      return true
    } catch (error) {
      console.error('Error al actualizar gasto:', error?.message, error)
      setToast({
        variant: 'error',
        message: error?.message ?? 'No se pudo actualizar el gasto',
      })
      return false
    }
  }

  const handleEditarGasto = (gasto) => {
    // Se cierra el detalle para no apilar dos modales.
    setFondoDetalleId(null)
    setTagDetalle(null)
    setEditingGasto(gasto)
    setShowGastoModal(true)
  }

  const handleEliminarGasto = async (gasto) => {
    if (estaCerrado) {
      setToast({
        variant: 'error',
        message: 'El período está cerrado: no se pueden eliminar gastos.',
      })
      return
    }
    const ok = await confirm({
      titulo: 'Eliminar gasto',
      mensaje: `¿Eliminar el gasto "${gasto.descripcion}"? Esta acción no se puede deshacer.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return

    try {
      await eliminarGasto.mutateAsync(gasto.id)
      setToast({ variant: 'success', message: 'Gasto eliminado correctamente' })
    } catch (error) {
      console.error('Error al eliminar gasto:', error?.message, error)
      setToast({
        variant: 'error',
        message: error?.message ?? 'No se pudo eliminar el gasto',
      })
    }
  }

  const handleSincronizarFondos = async () => {
    try {
      const creados = await sincronizarFondos.mutateAsync(periodo)
      setToast({
        variant: 'success',
        message: sinFondos
          ? 'Mes actualizado con tus tags, suscripciones y cuotas nuevas'
          : creados > 0
            ? `Fondos y categorías actualizados desde la plantilla (${creados} nuevo${creados === 1 ? '' : 's'})`
            : 'Fondos y categorías actualizados desde la plantilla',
      })
    } catch (error) {
      console.error('Error al sincronizar fondos:', error?.message, error)
      setToast({
        variant: 'error',
        message: error?.message ?? 'No se pudieron sincronizar los fondos',
      })
    }
  }

  const handleActualizarPresupuesto = async (fondoId, monto) => {
    try {
      await actualizarFondo.mutateAsync({
        fondoId,
        payload: { monto_presupuestado: monto },
      })
    } catch (error) {
      console.error('Error al actualizar presupuesto:', error?.message, error)
      setToast({
        variant: 'error',
        message: error?.message ?? 'No se pudo actualizar el presupuesto',
      })
    }
  }

  const handleCrearIngreso = async (ingresoData) => {
    try {
      await crearIngreso.mutateAsync({
        periodo_id: periodoData?.id,
        ...ingresoData,
      })
      setShowIngresoModal(false)
      setEditingIngreso(null)
      setToast({ variant: 'success', message: 'Ingreso registrado correctamente' })
      return true
    } catch (error) {
      console.error('Error al crear ingreso:', error)
      setToast({ variant: 'error', message: error?.message ?? 'No se pudo registrar el ingreso' })
      return false
    }
  }

  const handleActualizarIngreso = async (ingresoData, siguientes) => {
    try {
      let otros = 0
      if (siguientes) {
        otros = await editarIngresoFijo.mutateAsync({ id: editingIngreso.id, fila: ingresoData })
      } else {
        await actualizarIngreso.mutateAsync({ ingresoId: editingIngreso.id, payload: ingresoData })
      }
      setShowIngresoModal(false)
      setEditingIngreso(null)
      setToast({
        variant: 'success',
        message:
          otros > 0
            ? `Ingreso actualizado, también en ${otros === 1 ? 'el mes siguiente' : `${otros} meses siguientes`}`
            : 'Ingreso actualizado correctamente',
      })
      return true
    } catch (error) {
      console.error('Error al actualizar ingreso:', error)
      setToast({ variant: 'error', message: error?.message ?? 'No se pudo actualizar el ingreso' })
      return false
    }
  }

  const handleEliminarIngreso = async (ingresoId) => {
    try {
      await eliminarIngreso.mutateAsync(ingresoId)
      setToast({ variant: 'success', message: 'Ingreso eliminado' })
    } catch (error) {
      console.error('Error al eliminar ingreso:', error)
      setToast({ variant: 'error', message: error?.message ?? 'No se pudo eliminar el ingreso' })
    }
  }

  const handleEditarIngreso = (ingreso) => {
    setEditingIngreso(ingreso)
    setShowIngresoModal(true)
  }

  if (periodoLoading || fondosLoading) return <Spinner />

  return (
    <div className="space-y-6">
      {(periodoError || inicializar.isError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">No se pudo cargar o inicializar el período</p>
          <p className="mt-1">
            {periodoError?.message || inicializar.error?.message || 'Error desconocido'}
          </p>
          {(periodoError?.hint || inicializar.error?.hint) && (
            <p className="mt-1 opacity-80">{periodoError?.hint || inicializar.error?.hint}</p>
          )}
        </div>
      )}

      <AvisoCargosSinCategoria />

      {/* Navegacion de periodo + Acciones */}
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <PeriodSelector periodo={periodo} />
        </div>
        {periodoData && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSincronizarFondos}
              disabled={estaCerrado || sincronizarFondos.isPending}
              title={
                sinFondos
                  ? 'Trae al mes los tags, suscripciones y cuotas nuevas'
                  : 'Trae al mes los fondos y categorías nuevos de tu plantilla'
              }
              className="gap-2"
            >
              <RefreshCw
                className={`w-4 h-4 ${sincronizarFondos.isPending ? 'animate-spin' : ''}`}
              />
              {sincronizarFondos.isPending
                ? 'Sincronizando...'
                : sinFondos
                  ? 'Actualizar mes'
                  : 'Sincronizar Fondos'}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingIngreso(null)
                setShowIngresoModal(true)
              }}
              disabled={estaCerrado}
              className="gap-2"
            >
              <Plus className="w-4 h-4" />
              Agregar Ingreso
            </Button>
            {!estaCerrado && (
              <Link
                to={`/importar/${periodo}`}
                className="inline-flex min-h-[2.5rem] items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
              >
                <Upload className="w-4 h-4" />
                Importar
              </Link>
            )}
            {!sinFondos && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowHistorial(true)}
                className="gap-2"
              >
                <History className="w-4 h-4" />
                Historial
              </Button>
            )}
            <BotonCerrarPeriodo
              periodo={periodo}
              periodoEstado={periodoData?.estado}
              onSuccess={() => {
                // Refrescar datos
              }}
            />
          </div>
        )}
      </div>

      {/* Empty state: el periodo no existe aun */}
      {!periodoData ? (
        <>
          <EmptyState periodo={periodo} onInitialize={() => setShowInitModal(true)} />
          <InitializeModal
            isOpen={showInitModal}
            onClose={() => setShowInitModal(false)}
            onConfirm={handleInitialize}
            isLoading={inicializar.isPending}
          />
        </>
      ) : (
        <>
          {/* Tarjetas de resumen */}
          <SummaryCards resumen={resumen} />

          {sinFondos && !estaCerrado && frascos?.length > 0 && libre > 0 && (
            <Button variant="outline" onClick={() => setGuardarEn({})}>
              Guardar en un frasco
            </Button>
          )}

          {!estaCerrado && porConvertir?.length > 0 && (
            <p className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
              Ahora lo que ahorrás va en frascos, aparte de los fondos.{' '}
              <Link to="/ahorro" className="font-semibold underline">
                Revisá los saldos y pasá tus fondos de ahorro
              </Link>
            </p>
          )}
          {!estaCerrado && (
            <AportesPendientes
              periodoId={periodoData.id}
              onGuardar={(frasco, monto) => setGuardarEn({ frascoId: frasco.id, monto })}
            />
          )}
          {/* Primero los de ahorro: la conversion los separa. */}
          {!estaCerrado && porConvertir?.length === 0 && inversionesPorConvertir?.length > 0 && (
            <p className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
              Las inversiones ahora tienen su sección, con proyección y rendimiento real.{' '}
              <Link to="/inversiones" className="font-semibold underline">
                Revisá los saldos y pasá tus fondos de inversión
              </Link>
            </p>
          )}
          {!estaCerrado && (
            <AportesPendientesInversion
              periodoId={periodoData.id}
              onInvertir={(inversion, monto) => setInvertirEn({ inversionId: inversion.id, monto })}
            />
          )}

          {/* Fondos al 80 % o pasados */}
          {!estaCerrado && !sinFondos && <AvisoPresupuesto fondos={fondos} />}

          {/* Ritmo de gasto y comparación con meses anteriores */}
          <AnalisisMes periodo={periodo} fondos={fondos} resumen={resumen} />

          {sinFondos && (
            <div className="space-y-3">
              <GastoPorTag fondos={fondos} onVer={setTagDetalle} />
              <Button variant="outline" size="sm" onClick={() => setTagDetalle({})}>
                Ver todos los gastos del mes
              </Button>
            </div>
          )}

          {/* Panel de Ingresos (FASE 1 - Completado) */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Ingresos del Período</h3>
              <Button
                onClick={() => {
                  setEditingIngreso(null)
                  setShowIngresoModal(true)
                }}
                disabled={periodoData?.estado === 'cerrado'}
                className="gap-2"
              >
                <Plus className="w-4 h-4" />
                Agregar Ingreso
              </Button>
            </div>
            <IngresosDelMesPanel
              ingresos={ingresos}
              isLoading={ingresosLoading}
              onEdit={handleEditarIngreso}
              onDelete={handleEliminarIngreso}
              isDisabled={periodoData?.estado === 'cerrado' || eliminarIngreso.isPending}
            />
          </div>

          {/* Widget Dinero Sin Asignar (FASE 3) */}
          {!sinFondos && (
            <DineroSinAsignarWidget
              resumen={resumen}
              periodoEstado={periodoData?.estado}
              onPasarPlata={() => setPasarPlataA('')}
              onGuardarEnFrasco={frascos?.length ? () => setGuardarEn({}) : undefined}
            />
          )}

          {/* Lista de fondos */}
          {!sinFondos && (
            <div>
              <h2 className="mb-4 text-lg font-semibold text-slate-900">Fondos del Mes</h2>
              <FondosList
                fondos={fondos}
                deudas={deudas}
                onUpdatePresupuesto={handleActualizarPresupuesto}
                onVerGastos={(fondo) => setFondoDetalleId(fondo.id)}
                onAgregarPlata={(fondo) => setPasarPlataA(fondo.id)}
                onPagarDeuda={(deuda) => setDeudaAPagar(deuda.id)}
                isLocked={estaCerrado}
                isSaving={actualizarFondo.isPending}
              />
            </div>
          )}

          {/* Modales y Drawers */}
          {pasarPlataA !== null && (
            <TransferenciaFondosModal
              onClose={() => setPasarPlataA(null)}
              periodoId={periodoData.id}
              resumen={resumen}
              fondos={fondos}
              destinoInicial={pasarPlataA}
              onSuccess={() => {
                setPasarPlataA(null)
                setToast({ variant: 'success', message: 'Listo, la plata ya está en el fondo' })
              }}
            />
          )}
          {guardarEn && (
            <Modal isOpen onClose={() => setGuardarEn(null)} title="Guardar en un frasco">
              <MoverPlataFrasco
                periodoId={periodoData.id}
                sentido="guardar"
                frascoId={guardarEn.frascoId}
                montoInicial={guardarEn.monto}
                onCancelar={() => setGuardarEn(null)}
                onListo={(message) => {
                  setGuardarEn(null)
                  setToast({ variant: 'success', message })
                }}
              />
            </Modal>
          )}
          {deudaAPagar && (
            <Modal isOpen onClose={() => setDeudaAPagar(null)} title="Pagar una deuda">
              <PagarDeuda
                periodoId={periodoData.id}
                deudaId={deudaAPagar}
                onCancelar={() => setDeudaAPagar(null)}
                onListo={(message) => {
                  setDeudaAPagar(null)
                  setToast({ variant: 'success', message })
                }}
              />
            </Modal>
          )}
          {invertirEn && (
            <Modal isOpen onClose={() => setInvertirEn(null)} title="Invertir">
              <MoverPlataInversion
                periodoId={periodoData.id}
                sentido="invertir"
                inversionId={invertirEn.inversionId}
                montoInicial={invertirEn.monto}
                onCancelar={() => setInvertirEn(null)}
                onListo={(message) => {
                  setInvertirEn(null)
                  setToast({ variant: 'success', message })
                }}
              />
            </Modal>
          )}
          {(fondoDetalle || tagDetalle) && (
            <DetalleGastosModal
              titulo={
                fondoDetalle || tagDetalle.nombre
                  ? `Gastos de ${(fondoDetalle ?? tagDetalle).nombre}`
                  : 'Gastos del mes'
              }
              gastos={
                fondoDetalle ? gastosDelMes([fondoDetalle]) : gastosDelMes(fondos, tagDetalle.clave)
              }
              onClose={() => {
                setFondoDetalleId(null)
                setTagDetalle(null)
              }}
              onEdit={handleEditarGasto}
              onDelete={handleEliminarGasto}
              isLocked={estaCerrado}
              isDisabled={actualizarGasto.isPending || eliminarGasto.isPending}
            />
          )}
          <CreateGastoModal
            key={editingGasto?.id ?? 'nuevo-gasto'}
            isOpen={showGastoModal}
            onClose={() => {
              setShowGastoModal(false)
              setEditingGasto(null)
            }}
            onSubmit={editingGasto ? handleActualizarGasto : handleCrearGasto}
            fondos={fondosVigentes(fondos, editingGasto?.fondo_id)}
            periodoId={periodoData.id}
            isLoading={crearGasto.isPending || actualizarGasto.isPending}
            initialData={
              editingGasto
                ? {
                    monto: String(editingGasto.monto ?? ''),
                    descripcion: editingGasto.descripcion ?? '',
                    fecha_transaccion: editingGasto.fecha_transaccion,
                    fondo_id: editingGasto.fondo_id,
                    categoria_mensual_id: editingGasto.categoria_mensual_id,
                    medio_pago: editingGasto.medio_pago,
                    tarjeta_id: editingGasto.tarjeta_id,
                    moneda: editingGasto.moneda,
                    monto_original: editingGasto.monto_original,
                    cotizacion: editingGasto.cotizacion,
                    tipo_cotizacion: editingGasto.tipo_cotizacion,
                    cuenta_id: editingGasto.cuenta_id,
                  }
                : null
            }
          />

          <CreateIngresoModal
            key={editingIngreso?.id ?? 'nuevo-ingreso'}
            isOpen={showIngresoModal}
            onClose={() => {
              setShowIngresoModal(false)
              setEditingIngreso(null)
            }}
            onSubmit={editingIngreso ? handleActualizarIngreso : handleCrearIngreso}
            periodo={periodo}
            isLoading={
              crearIngreso.isPending || actualizarIngreso.isPending || editarIngresoFijo.isPending
            }
            initialData={
              editingIngreso
                ? {
                    descripcion: editingIngreso.descripcion,
                    monto: String(editingIngreso.monto_original ?? editingIngreso.monto ?? ''),
                    moneda: editingIngreso.moneda ?? 'ARS',
                    cotizacion: String(editingIngreso.cotizacion ?? ''),
                    tipo_cotizacion: editingIngreso.tipo_cotizacion ?? 'mep',
                    es_fijo: editingIngreso.es_fijo,
                    fecha: editingIngreso.fecha,
                    cuenta_id: editingIngreso.cuenta_id ?? '',
                  }
                : null
            }
          />

          <HistorialTransferenciasDrawer
            isOpen={showHistorial}
            onClose={() => setShowHistorial(false)}
            periodoId={periodoData?.id}
          />
        </>
      )}

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </div>
  )
}
