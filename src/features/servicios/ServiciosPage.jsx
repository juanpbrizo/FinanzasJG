import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import {
  cotizacionSuscripciones,
  formatEnMoneda,
  suscripcionEnPesos,
} from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import {
  cotizacionServicios,
  montoVigente,
  proximoCambio,
  suscripcionPorMes,
  totalServicios,
} from '@finanzasjg/core/servicios/calcular'
import {
  useEliminarServicio,
  usePausarServicio,
  useServicios,
} from '@finanzasjg/core/servicios/hooks'
import {
  useActualizarSuscripcion,
  useCrearSuscripcion,
  useEliminarSuscripcion,
  useSuscripciones,
} from '@finanzasjg/core/suscripciones/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import Button from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import Modal from '../../components/ui/Modal'
import Selector from '../ahorro/components/Selector'
import Spinner from '../../components/ui/Spinner'
import Toast from '../../components/ui/Toast'
import CambiarMonto from './components/CambiarMonto'
import FormularioServicio from './components/FormularioServicio'
import SuscripcionesForm from './components/SuscripcionesForm'

const MEDIOS = {
  transferencia: 'Transferencia',
  debito: 'Débito',
  efectivo: 'Efectivo',
  credito: 'Tarjeta de crédito',
}
const FRECUENCIAS = {
  BIMESTRAL: 'cada 2 meses',
  TRIMESTRAL: 'cada 3 meses',
  SEMESTRAL: 'cada 6 meses',
  ANUAL: 'una vez por año',
}

function Accion({ peligro, ...props }) {
  return (
    <button
      type="button"
      className={`rounded px-2 py-1 text-xs font-medium disabled:opacity-50 ${
        peligro ? 'text-red-700 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-100'
      }`}
      {...props}
    />
  )
}

function Fila({ nombre, activo, monto, detalles, children }) {
  return (
    <li className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`font-semibold ${activo ? 'text-slate-900' : 'text-slate-500'}`}>
            {nombre}
            {!activo && ' (en pausa)'}
          </h3>
          {detalles.filter(Boolean).map((d) => (
            <p key={d} className="mt-0.5 text-xs text-slate-600">
              {d}
            </p>
          ))}
        </div>
        <span
          className={`whitespace-nowrap font-semibold ${activo ? 'text-slate-900' : 'text-slate-500'}`}
        >
          {monto}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-1">{children}</div>
    </li>
  )
}

/** Todo lo que se cobra solo cada mes: servicios fijos y suscripciones de tarjeta. */
export default function ServiciosPage() {
  const confirm = useConfirm()
  const { data: servicios, isLoading: cargandoServicios, error } = useServicios()
  const { data: suscripciones, isLoading: cargandoSuscripciones } = useSuscripciones()
  const { data: tarjetas } = useTarjetas()
  const { data: cuentas } = useSaldosCuentas()
  const { data: fondos } = useFondosPlantilla()
  const { data: cotizaciones } = useCotizaciones()
  const pausar = usePausarServicio()
  const eliminar = useEliminarServicio()
  const crearSuscripcion = useCrearSuscripcion()
  const actualizarSuscripcion = useActualizarSuscripcion()
  const eliminarSuscripcion = useEliminarSuscripcion()

  // null = cerrado; { tipo: 'nuevo' | 'servicio' | 'monto' | 'suscripcion', item }
  const [abierto, setAbierto] = useState(null)
  const [medio, setMedio] = useState('transferencia')
  const [toast, setToast] = useState(null)

  if (cargandoServicios || cargandoSuscripciones) return <Spinner />

  const periodo = periodoActual()
  const categorias = (fondos ?? []).flatMap((f) =>
    (f.categorias_plantilla ?? []).map((c) => ({ ...c, fondo_nombre: f.nombre })),
  )
  const nombreCategoria = (id) => {
    const c = categorias.find((x) => x.id === id)
    return c && `${c.fondo_nombre} › ${c.nombre}`
  }

  const dolarSuscripciones = cotizacionSuscripciones(cotizaciones)
  const dolarServicios = cotizacionServicios(cotizaciones)
  const activas = (suscripciones ?? []).filter((s) => s.activa)
  const total =
    totalServicios(servicios ?? [], periodo, dolarServicios) +
    activas.reduce(
      (suma, s) =>
        suma + suscripcionPorMes(suscripcionEnPesos(s, dolarSuscripciones) ?? 0, s.frecuencia),
      0,
    )
  const faltaCotizacion =
    (!dolarSuscripciones && activas.some((s) => s.moneda === 'USD')) ||
    (!dolarServicios &&
      (servicios ?? []).some((s) => s.activo && montoVigente(s, periodo)?.moneda === 'USD'))

  // Una sola lista por nombre; lo que está en pausa va al final.
  const lista = [
    ...(servicios ?? []).map((item) => ({ item, activo: item.activo, servicio: true })),
    ...(suscripciones ?? []).map((item) => ({ item, activo: item.activa, servicio: false })),
  ].sort(
    (a, b) =>
      Number(b.activo) - Number(a.activo) || a.item.nombre.localeCompare(b.item.nombre, 'es'),
  )

  const listo = (message) => {
    setAbierto(null)
    setToast({ variant: 'success', message })
  }
  const intentar = async (accion, exito) => {
    try {
      await accion()
      setToast({ variant: 'success', message: exito })
    } catch (err) {
      setToast({ variant: 'error', message: err?.message ?? 'No se pudo guardar' })
    }
  }

  const borrar = async (item, esServicio) => {
    const ok = await confirm({
      titulo: `Eliminar ${item.nombre}`,
      mensaje: esServicio
        ? 'Deja de descontarse. Los cobros que ya hiciste quedan como están.'
        : '¿Eliminar esta suscripción? No se puede deshacer.',
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    const accion = esServicio ? eliminar : eliminarSuscripcion
    await intentar(() => accion.mutateAsync(item.id), `${item.nombre} eliminado`)
  }

  const cambiarPausa = (item, esServicio) =>
    intentar(
      () =>
        esServicio
          ? pausar.mutateAsync({ id: item.id, activo: !item.activo })
          : actualizarSuscripcion.mutateAsync({
              suscripcionId: item.id,
              payload: { activa: !item.activa },
            }),
      (esServicio ? item.activo : item.activa)
        ? `${item.nombre} en pausa: no se descuenta en los próximos meses`
        : `${item.nombre} se vuelve a descontar al armar el próximo mes`,
    )

  const filaServicio = (s) => {
    const vigente = montoVigente(s, periodo)
    const cambio = proximoCambio(s, periodo)
    const cuenta = cuentas?.find((c) => c.id === s.cuentaId)
    return (
      <Fila
        key={s.id}
        nombre={s.nombre}
        activo={s.activo}
        monto={
          vigente
            ? formatEnMoneda(vigente.moneda, vigente.monto)
            : formatEnMoneda(cambio.moneda, cambio.monto)
        }
        detalles={[
          `${MEDIOS[s.medioPago]}${cuenta ? ` desde ${cuenta.nombre}` : ''} · día ${s.dia}`,
          nombreCategoria(s.categoriaId) ?? 'Línea «Servicios fijos»',
          !vigente && `Empieza en ${formatMonthLabel(cambio.desde)}`,
          vigente &&
            cambio &&
            `Pasa a ${formatEnMoneda(cambio.moneda, cambio.monto)} en ${formatMonthLabel(cambio.desde)}`,
        ]}
      >
        <Accion onClick={() => setAbierto({ tipo: 'monto', item: s })}>Cambiar monto</Accion>
        <Accion
          onClick={() => {
            setMedio(s.medioPago)
            setAbierto({ tipo: 'servicio', item: s })
          }}
        >
          Editar
        </Accion>
        <Accion onClick={() => cambiarPausa(s, true)} disabled={pausar.isPending}>
          {s.activo ? 'Pausar' : 'Reanudar'}
        </Accion>
        <Accion peligro onClick={() => borrar(s, true)} disabled={eliminar.isPending}>
          Eliminar
        </Accion>
      </Fila>
    )
  }

  const filaSuscripcion = (s) => (
    <Fila
      key={s.id}
      nombre={s.nombre}
      activo={s.activa}
      monto={formatEnMoneda(s.moneda, Number(s.monto))}
      detalles={[
        `Tarjeta ${tarjetas?.find((t) => t.id === s.tarjeta_id)?.nombre ?? ''} · día ${s.dia_vencimiento}`,
        nombreCategoria(s.categoria_plantilla_id) ?? 'Sin categoría: no se cobra',
        FRECUENCIAS[s.frecuencia] && `Se cobra ${FRECUENCIAS[s.frecuencia]}`,
      ]}
    >
      <Accion onClick={() => setAbierto({ tipo: 'suscripcion', item: s })}>Editar</Accion>
      <Accion onClick={() => cambiarPausa(s, false)} disabled={actualizarSuscripcion.isPending}>
        {s.activa ? 'Pausar' : 'Reanudar'}
      </Accion>
      <Accion peligro onClick={() => borrar(s, false)} disabled={eliminarSuscripcion.isPending}>
        Eliminar
      </Accion>
    </Fila>
  )

  const conTarjeta =
    abierto?.tipo === 'suscripcion' || (abierto?.tipo === 'nuevo' && medio === 'credito')
  const titulo = {
    nuevo: 'Nuevo servicio',
    servicio: `Editar ${abierto?.item?.nombre}`,
    suscripcion: `Editar ${abierto?.item?.nombre}`,
    monto: `Monto de ${abierto?.item?.nombre}`,
  }[abierto?.tipo]

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Servicios</h1>
            <p className="mt-1 text-sm text-slate-600">
              Lo que pagás todos los meses. Se descuenta solo cuando armás el mes.
            </p>
          </div>
          <Button
            className="gap-2"
            onClick={() => {
              setMedio('transferencia')
              setAbierto({ tipo: 'nuevo' })
            }}
          >
            <Plus className="h-4 w-4" />
            Nuevo servicio
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            No se pudieron cargar los servicios: {error.message}
          </p>
        )}
        {faltaCotizacion && (
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Hay servicios en dólares y no hay cotización cargada: no se descuentan hasta que la
            cargues en{' '}
            <Link to="/configuracion" className="underline">
              Configuración › Dólar
            </Link>
            .
          </p>
        )}

        {lista.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-600">
            Todavía no cargaste servicios. Empezá por el alquiler, la luz o Netflix.
          </p>
        ) : (
          <>
            <section className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-sm text-slate-600">Total por mes</h2>
              <p className="text-2xl font-bold text-slate-900">{formatCurrency(total)}</p>
              {activas.some((s) => s.frecuencia !== 'MENSUAL') && (
                <p className="mt-1 text-xs text-slate-500">
                  Lo que no se cobra todos los meses cuenta solo su parte mensual.
                </p>
              )}
            </section>
            <ul className="grid gap-3 lg:grid-cols-2">
              {lista.map(({ item, servicio }) =>
                servicio ? filaServicio(item) : filaSuscripcion(item),
              )}
            </ul>
          </>
        )}
      </div>
      <Modal isOpen={Boolean(abierto)} onClose={() => setAbierto(null)} title={titulo}>
        <div className="space-y-4">
          {(abierto?.tipo === 'nuevo' || abierto?.tipo === 'servicio') && (
            <Selector
              id="servicio-medio"
              label="Cómo se paga"
              value={medio}
              onChange={(e) => setMedio(e.target.value)}
            >
              {Object.entries(MEDIOS)
                .filter(([valor]) => valor !== 'credito' || abierto.tipo === 'nuevo')
                .map(([valor, etiqueta]) => (
                  <option key={valor} value={valor}>
                    {etiqueta}
                  </option>
                ))}
            </Selector>
          )}
          {abierto?.tipo === 'monto' && (
            <CambiarMonto
              servicio={servicios.find((s) => s.id === abierto.item.id) ?? abierto.item}
              onListo={listo}
            />
          )}
          {!conTarjeta && (abierto?.tipo === 'nuevo' || abierto?.tipo === 'servicio') && (
            <FormularioServicio servicio={abierto.item} medioPago={medio} onListo={listo} />
          )}
          {conTarjeta && (
            <SuscripcionesForm
              key={abierto.item?.id ?? 'nueva'}
              tarjetas={tarjetas}
              categorias={categorias}
              suscripcionInicial={abierto.item}
              onSubmit={async (payload) => {
                if (abierto.item)
                  await actualizarSuscripcion.mutateAsync({
                    suscripcionId: abierto.item.id,
                    payload,
                  })
                else await crearSuscripcion.mutateAsync(payload)
                listo(abierto.item ? 'Suscripción actualizada' : 'Suscripción creada')
              }}
              isLoading={crearSuscripcion.isPending || actualizarSuscripcion.isPending}
            />
          )}
        </div>
      </Modal>

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </>
  )
}
