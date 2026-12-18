import { useMemo, useState } from 'react'
import Spinner from '../../components/ui/Spinner'
import Modal from '../../components/ui/Modal'
import Toast from '../../components/ui/Toast'
import SuscripcionesForm from './components/SuscripcionesForm'
import SuscripcionesList from './components/SuscripcionesList'
import {
  useSuscripciones,
  useCrearSuscripcion,
  useActualizarSuscripcion,
  useDesactivarSuscripcion,
  useEliminarSuscripcion,
} from '@finanzasjg/core/suscripciones/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { useConfirm } from '../../components/ui/confirmContext'
import { Link } from 'react-router-dom'
import { cotizacionSuscripciones, suscripcionEnPesos } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'

/**
 * SuscripcionesPage: Gestión de suscripciones recurrentes.
 */
export default function SuscripcionesPage() {
  const confirm = useConfirm()
  const [suscripcionEnEdicion, setSuscripcionEnEdicion] = useState(null)
  const [toast, setToast] = useState(null)

  // Queries
  const { data: suscripciones, isLoading: suscripcionesLoading } = useSuscripciones()
  const { data: tarjetas } = useTarjetas()
  const { data: fondosPlantilla } = useFondosPlantilla()

  // Mutations
  const crearSuscripcion = useCrearSuscripcion()
  const actualizarSuscripcion = useActualizarSuscripcion()
  const desactivarSuscripcion = useDesactivarSuscripcion()
  const eliminarSuscripcion = useEliminarSuscripcion()

  // Extrae categorías de fondos plantilla
  const categorias = fondosPlantilla
    ? fondosPlantilla.flatMap((fondo) =>
        fondo.categorias_plantilla
          ? fondo.categorias_plantilla.map((c) => ({ ...c, fondo_nombre: fondo.nombre }))
          : [],
      )
    : []

  const handleCrearSuscripcion = async (payload) => {
    await crearSuscripcion.mutateAsync(payload)
  }

  const handleEditarSuscripcion = (suscripcion) => {
    setSuscripcionEnEdicion(suscripcion)
  }

  const handleActualizarSuscripcion = async (payload) => {
    await actualizarSuscripcion.mutateAsync({
      suscripcionId: suscripcionEnEdicion.id,
      payload,
    })
    setSuscripcionEnEdicion(null)
  }

  const handleDesactivarSuscripcion = async (suscripcionId) => {
    const ok = await confirm({
      titulo: 'Desactivar suscripción',
      mensaje: 'Deja de cobrarse a partir del próximo mes que inicialices o sincronices.',
      textoConfirmar: 'Desactivar',
    })
    if (!ok) return
    try {
      await desactivarSuscripcion.mutateAsync(suscripcionId)
      setToast({ variant: 'success', message: 'Suscripción desactivada' })
    } catch (error) {
      setToast({ variant: 'error', message: error?.message ?? 'No se pudo desactivar' })
    }
  }

  const handleEliminarSuscripcion = async (suscripcionId) => {
    const ok = await confirm({
      titulo: 'Eliminar suscripción',
      mensaje: '¿Eliminar esta suscripción? No se puede deshacer.',
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await eliminarSuscripcion.mutateAsync(suscripcionId)
      setToast({ variant: 'success', message: 'Suscripción eliminada' })
    } catch (error) {
      setToast({ variant: 'error', message: error?.message ?? 'No se pudo eliminar' })
    }
  }

  // Calcula total de comprometido por suscripciones activas
  const { data: cotizaciones } = useCotizaciones()
  const cotizacion = cotizacionSuscripciones(cotizaciones)
  const faltaCotizacion = (suscripciones || []).some(
    (s) => s.activa && s.moneda === 'USD' && !cotizacion,
  )
  const totalSuscripciones = useMemo(
    () =>
      (suscripciones || [])
        .filter((s) => s.activa)
        .reduce((sum, s) => sum + (suscripcionEnPesos(s, cotizacion) ?? 0), 0),
    [suscripciones, cotizacion],
  )

  if (suscripcionesLoading) return <Spinner />

  return (
    <div className="space-y-6 sm:space-y-8">
      {faltaCotizacion && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Tenés suscripciones en dólares y no hay cotización cargada: no se van a cobrar hasta que
          la cargues en{' '}
          <Link to="/configuracion" className="underline">
            Configuración › Dólar
          </Link>
          .
        </p>
      )}
      {/* Sección: Resumen */}
      {(suscripciones || []).filter((s) => s.activa).length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Resumen de Suscripciones
          </h2>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-600">Suscripciones activas</p>
              <p className="text-2xl font-bold text-slate-900">
                {(suscripciones || []).filter((s) => s.activa).length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-600">Gasto mensual comprometido</p>
              <p className="text-2xl font-bold text-slate-900">
                {new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(
                  totalSuscripciones,
                )}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Sección: Gestión */}
      <section>
        <h2 className="mb-4 text-xl sm:text-2xl font-bold text-slate-900">
          Crear suscripción recurrente
        </h2>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Formulario */}
          <div>
            <SuscripcionesForm
              tarjetas={tarjetas}
              categorias={categorias}
              onSubmit={handleCrearSuscripcion}
              isLoading={crearSuscripcion.isPending}
            />
          </div>

          {/* Lista */}
          <div>
            <h3 className="mb-3 text-base sm:text-lg font-semibold text-slate-900">
              Suscripciones registradas
            </h3>
            <SuscripcionesList
              suscripciones={suscripciones}
              tarjetas={tarjetas}
              categorias={categorias}
              onEdit={handleEditarSuscripcion}
              onDesactivar={handleDesactivarSuscripcion}
              onEliminar={handleEliminarSuscripcion}
              isLoading={desactivarSuscripcion.isPending || eliminarSuscripcion.isPending}
            />
          </div>
        </div>
      </section>

      {/* Modal de edición: el `key` remonta el formulario para que precargue */}
      <Modal
        isOpen={Boolean(suscripcionEnEdicion)}
        onClose={() => setSuscripcionEnEdicion(null)}
        title="Editar suscripción"
      >
        {suscripcionEnEdicion && (
          <SuscripcionesForm
            key={suscripcionEnEdicion.id}
            tarjetas={tarjetas}
            categorias={categorias}
            suscripcionInicial={suscripcionEnEdicion}
            onSubmit={handleActualizarSuscripcion}
            onCancel={() => setSuscripcionEnEdicion(null)}
            isLoading={actualizarSuscripcion.isPending}
          />
        )}
      </Modal>

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </div>
  )
}
