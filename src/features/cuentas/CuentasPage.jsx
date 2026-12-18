import { useState } from 'react'
import { ArrowLeftRight, ChevronDown, ChevronUp, Plus } from 'lucide-react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import Toast from '../../components/ui/Toast'
import { useConfirm } from '../../components/ui/confirmContext'
import { formatCurrency, formatDate, hoyLocal } from '@finanzasjg/core/formatters'
import { formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import {
  ajusteParaConciliar,
  armarTransferencia,
  totalesPorMoneda,
  TIPOS_CUENTA,
} from '@finanzasjg/core/cuentas/conciliar'
import {
  useActividadCuenta,
  useActualizarCuenta,
  useCrearCuenta,
  useEliminarCuenta,
  useRegistrarMovimientoCuenta,
  useSaldosCuentas,
} from '@finanzasjg/core/cuentas/hooks'

const SELECT =
  'block w-full rounded-md border-0 px-3 py-2.5 text-base text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-inset focus:ring-slate-900'

const enMoneda = (moneda, monto) => (moneda === 'USD' ? formatUsd(monto) : formatCurrency(monto))
const nombreTipo = (tipo) => TIPOS_CUENTA.find((t) => t.valor === tipo)?.etiqueta ?? tipo

function Etiqueta({ htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-700">
      {children}
    </label>
  )
}

function FormularioCuenta({ cuenta, onListo, onError }) {
  const confirm = useConfirm()
  const crear = useCrearCuenta()
  const actualizar = useActualizarCuenta()
  const eliminar = useEliminarCuenta()
  const [datos, setDatos] = useState({
    nombre: cuenta?.nombre ?? '',
    tipo: cuenta?.tipo ?? 'banco',
    moneda: cuenta?.moneda ?? 'ARS',
    saldo_inicial: cuenta ? String(cuenta.saldo_inicial) : '',
    fecha_saldo_inicial: cuenta?.fecha_saldo_inicial ?? hoyLocal(),
    activa: cuenta?.activa ?? true,
  })
  const cambiar = (e) => setDatos((d) => ({ ...d, [e.target.name]: e.target.value }))
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const enviar = (e) => {
    e.preventDefault()
    const comun = {
      nombre: datos.nombre,
      tipo: datos.tipo,
      saldo_inicial: Number(datos.saldo_inicial || 0),
      fecha_saldo_inicial: datos.fecha_saldo_inicial,
    }
    if (cuenta) {
      actualizar.mutate(
        { id: cuenta.id, cambios: { ...comun, activa: datos.activa } },
        { onSuccess: () => onListo('Cuenta actualizada'), onError },
      )
    } else {
      crear.mutate(
        { ...comun, moneda: datos.moneda },
        { onSuccess: () => onListo('Cuenta creada'), onError },
      )
    }
  }

  const borrar = async () => {
    const ok = await confirm({
      titulo: 'Eliminar cuenta',
      mensaje: `¿Eliminar "${cuenta.nombre}"? Los gastos e ingresos quedan sin cuenta y se borran sus transferencias.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (ok) eliminar.mutate(cuenta.id, { onSuccess: () => onListo('Cuenta eliminada'), onError })
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Input
        id="cuenta-nombre"
        name="nombre"
        label="Nombre"
        placeholder="Ej: Mercado Pago, Galicia, Billetera"
        value={datos.nombre}
        onChange={cambiar}
        required
      />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Etiqueta htmlFor="cuenta-tipo">Tipo</Etiqueta>
          <select
            id="cuenta-tipo"
            name="tipo"
            className={SELECT}
            value={datos.tipo}
            onChange={cambiar}
          >
            {TIPOS_CUENTA.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.etiqueta}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Etiqueta htmlFor="cuenta-moneda">Moneda</Etiqueta>
          <select
            id="cuenta-moneda"
            name="moneda"
            className={SELECT}
            value={datos.moneda}
            onChange={cambiar}
            disabled={Boolean(cuenta)}
          >
            <option value="ARS">Pesos</option>
            <option value="USD">Dólares</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="cuenta-saldo"
          name="saldo_inicial"
          type="number"
          inputMode="decimal"
          step="0.01"
          label="Saldo inicial"
          value={datos.saldo_inicial}
          onChange={cambiar}
        />
        <Input
          id="cuenta-fecha"
          name="fecha_saldo_inicial"
          type="date"
          label="A la fecha"
          value={datos.fecha_saldo_inicial}
          onChange={cambiar}
          required
        />
      </div>
      <p className="text-xs text-slate-500">
        El saldo se calcula desde esa fecha sumando ingresos y restando los gastos que tengan esta
        cuenta. Los gastos con tarjeta de crédito no la tocan hasta que pagás el resumen.
      </p>
      {cuenta && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={datos.activa}
            onChange={(e) => setDatos((d) => ({ ...d, activa: e.target.checked }))}
          />
          Activa
        </label>
      )}
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        {cuenta && (
          <Button type="button" variant="danger" onClick={borrar} disabled={ocupado}>
            Eliminar
          </Button>
        )}
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Guardando...' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}

function FormularioMovimiento({ cuentas, onListo, onError }) {
  const registrar = useRegistrarMovimientoCuenta()
  const activas = cuentas.filter((c) => c.activa)
  const [datos, setDatos] = useState({
    tipo: 'transferencia',
    desde: activas[0]?.id ?? '',
    hacia: activas[1]?.id ?? '',
    monto: '',
    montoDestino: '',
    fecha: hoyLocal(),
    descripcion: '',
  })
  const [error, setError] = useState(null)
  const cambiar = (e) => setDatos((d) => ({ ...d, [e.target.name]: e.target.value }))
  const desde = cuentas.find((c) => c.id === datos.desde)
  const hacia = cuentas.find((c) => c.id === datos.hacia)
  const cambiaMoneda =
    datos.tipo === 'transferencia' && desde && hacia && desde.moneda !== hacia.moneda

  const enviar = (e) => {
    e.preventDefault()
    setError(null)
    try {
      const monto = Number(datos.monto)
      let mov
      if (datos.tipo === 'transferencia') {
        if (!desde || !hacia) throw new Error('Elegí las dos cuentas.')
        mov = armarTransferencia({
          desde,
          hacia,
          monto,
          montoDestino: Number(datos.montoDestino),
          fecha: datos.fecha,
          descripcion: datos.descripcion,
        })
      } else {
        if (!(monto > 0)) throw new Error('El monto debe ser mayor a 0.')
        const sale = datos.tipo === 'egreso'
        mov = {
          tipo: datos.tipo,
          desde_cuenta_id: sale ? datos.desde : null,
          hacia_cuenta_id: sale ? null : datos.hacia,
          monto,
          fecha: datos.fecha,
          descripcion: datos.descripcion.trim() || null,
        }
      }
      registrar.mutate(mov, { onSuccess: () => onListo('Movimiento registrado'), onError })
    } catch (err) {
      setError(err.message)
    }
  }

  const selectorCuenta = (nombre, etiqueta) => (
    <div>
      <Etiqueta htmlFor={`mov-${nombre}`}>{etiqueta}</Etiqueta>
      <select
        id={`mov-${nombre}`}
        name={nombre}
        className={SELECT}
        value={datos[nombre]}
        onChange={cambiar}
        required
      >
        <option value="">Elegí una cuenta</option>
        {activas.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre} ({c.moneda === 'USD' ? 'USD' : '$'})
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div>
        <Etiqueta htmlFor="mov-tipo">Qué querés registrar</Etiqueta>
        <select id="mov-tipo" name="tipo" className={SELECT} value={datos.tipo} onChange={cambiar}>
          <option value="transferencia">Transferencia entre cuentas (o compra de dólares)</option>
          <option value="egreso">Sale plata (pago del resumen, retiro…)</option>
          <option value="ingreso">Entra plata que no es un ingreso del mes</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {datos.tipo !== 'ingreso' && selectorCuenta('desde', 'Desde')}
        {datos.tipo !== 'egreso' && selectorCuenta('hacia', 'Hacia')}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="mov-monto"
          name="monto"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          label={cambiaMoneda ? `Sale (${desde.moneda === 'USD' ? 'USD' : '$'})` : 'Monto'}
          value={datos.monto}
          onChange={cambiar}
          required
        />
        {cambiaMoneda ? (
          <Input
            id="mov-monto-destino"
            name="montoDestino"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            label={`Entra (${hacia.moneda === 'USD' ? 'USD' : '$'})`}
            value={datos.montoDestino}
            onChange={cambiar}
            required
          />
        ) : (
          <Input
            id="mov-fecha"
            name="fecha"
            type="date"
            label="Fecha"
            value={datos.fecha}
            onChange={cambiar}
            required
          />
        )}
      </div>
      {cambiaMoneda && (
        <Input
          id="mov-fecha"
          name="fecha"
          type="date"
          label="Fecha"
          value={datos.fecha}
          onChange={cambiar}
          required
        />
      )}
      <Input
        id="mov-descripcion"
        name="descripcion"
        label="Descripción (opcional)"
        value={datos.descripcion}
        onChange={cambiar}
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={registrar.isPending}>
          {registrar.isPending ? 'Guardando...' : 'Registrar'}
        </Button>
      </div>
    </form>
  )
}

function FormularioConciliar({ cuenta, onListo, onError }) {
  const registrar = useRegistrarMovimientoCuenta()
  const [real, setReal] = useState('')
  const ajuste =
    real === '' ? undefined : ajusteParaConciliar(cuenta.id, cuenta.saldo, Number(real), hoyLocal())

  const enviar = (e) => {
    e.preventDefault()
    if (!ajuste) return onListo('El saldo ya coincide')
    registrar.mutate(ajuste, { onSuccess: () => onListo('Saldo conciliado'), onError })
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <p className="text-sm text-slate-600">
        Según la app hay <strong>{enMoneda(cuenta.moneda, cuenta.saldo)}</strong>. Escribí lo que
        ves en el banco o en la billetera y se registra un ajuste por la diferencia.
      </p>
      <Input
        id="conciliar-real"
        type="number"
        inputMode="decimal"
        step="0.01"
        label="Saldo real"
        value={real}
        onChange={(e) => setReal(e.target.value)}
        autoFocus
        required
      />
      {ajuste && (
        <p className="text-sm text-slate-600" aria-live="polite">
          Ajuste de {ajuste.hacia_cuenta_id ? '+' : '−'}
          {enMoneda(cuenta.moneda, ajuste.monto)}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={registrar.isPending}>
          Conciliar
        </Button>
      </div>
    </form>
  )
}

function Actividad({ cuenta }) {
  const { data, isLoading, error } = useActividadCuenta(cuenta)
  if (isLoading) return <p className="text-sm text-slate-500">Cargando...</p>
  if (error) return <p className="text-sm text-red-700">{error.message}</p>
  if (!data?.length) return <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {data.map((a) => (
        <li key={`${a.origen}-${a.id}`} className="flex justify-between gap-3 py-2">
          <span className="min-w-0 truncate text-slate-800">
            {a.descripcion}
            <span className="ml-2 text-xs text-slate-500">{formatDate(a.fecha)}</span>
          </span>
          <span className={a.importe < 0 ? 'text-slate-900' : 'text-emerald-700'}>
            {a.importe > 0 ? '+' : '−'}
            {enMoneda(cuenta.moneda, Math.abs(a.importe))}
          </span>
        </li>
      ))}
    </ul>
  )
}

function TarjetaCuenta({ cuenta, onEditar, onConciliar }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <div
      className={`space-y-3 rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 ${
        cuenta.activa ? '' : 'opacity-60'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">{cuenta.nombre}</h3>
          <p className="text-xs text-slate-500">
            {nombreTipo(cuenta.tipo)}
            {cuenta.activa ? '' : ' · inactiva'}
          </p>
        </div>
        <p className={`text-lg font-bold ${cuenta.saldo < 0 ? 'text-red-700' : 'text-slate-900'}`}>
          {enMoneda(cuenta.moneda, cuenta.saldo)}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={onConciliar}>
          Conciliar
        </Button>
        <Button size="sm" variant="secondary" onClick={onEditar}>
          Editar
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setAbierta((a) => !a)}
          aria-expanded={abierta}
        >
          Movimientos
          {abierta ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>
      {abierta && <Actividad cuenta={cuenta} />}
    </div>
  )
}

/** F2: cuentas y billeteras con saldo real. */
export default function CuentasPage() {
  const { data: cuentas, isLoading, error } = useSaldosCuentas()
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)

  if (isLoading) return <Spinner />
  if (error) {
    return (
      <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
        No se pudieron cargar las cuentas: {error.message}
      </div>
    )
  }

  const cerrar = () => setModal(null)
  const listo = (mensaje) => {
    setModal(null)
    setToast({ variant: 'success', message: mensaje })
  }
  const fallo = (err) => setToast({ variant: 'error', message: err?.message ?? 'Falló' })
  const totales = totalesPorMoneda(cuentas ?? [])
  const hayDolares = (cuentas ?? []).some((c) => c.moneda === 'USD')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Cuentas y billeteras</h1>
        <div className="flex gap-2">
          {(cuentas ?? []).length > 0 && (
            <Button variant="secondary" onClick={() => setModal({ tipo: 'movimiento' })}>
              <ArrowLeftRight className="h-4 w-4" />
              Transferir
            </Button>
          )}
          <Button onClick={() => setModal({ tipo: 'cuenta' })}>
            <Plus className="h-4 w-4" />
            Nueva cuenta
          </Button>
        </div>
      </div>

      {(cuentas ?? []).length === 0 ? (
        <div className="rounded-lg bg-slate-50 p-6 text-sm text-slate-600">
          Cargá dónde tenés la plata (banco, Mercado Pago, efectivo) con su saldo de hoy. Después,
          al registrar un gasto o un ingreso, elegí la cuenta y el saldo se actualiza solo.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-6 rounded-lg bg-slate-900 p-4 text-white">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-300">Total en pesos</p>
              <p className="text-2xl font-bold">{formatCurrency(totales.ARS)}</p>
            </div>
            {hayDolares && (
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-300">Total en dólares</p>
                <p className="text-2xl font-bold">{formatUsd(totales.USD)}</p>
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {cuentas.map((c) => (
              <TarjetaCuenta
                key={c.id}
                cuenta={c}
                onEditar={() => setModal({ tipo: 'cuenta', cuenta: c })}
                onConciliar={() => setModal({ tipo: 'conciliar', cuenta: c })}
              />
            ))}
          </div>
        </>
      )}

      <Modal
        isOpen={modal?.tipo === 'cuenta'}
        onClose={cerrar}
        title={modal?.cuenta ? 'Editar cuenta' : 'Nueva cuenta'}
      >
        {modal?.tipo === 'cuenta' && (
          <FormularioCuenta cuenta={modal.cuenta} onListo={listo} onError={fallo} />
        )}
      </Modal>
      <Modal isOpen={modal?.tipo === 'movimiento'} onClose={cerrar} title="Mover plata">
        {modal?.tipo === 'movimiento' && (
          <FormularioMovimiento cuentas={cuentas ?? []} onListo={listo} onError={fallo} />
        )}
      </Modal>
      <Modal
        isOpen={modal?.tipo === 'conciliar'}
        onClose={cerrar}
        title={`Conciliar ${modal?.cuenta?.nombre ?? ''}`}
      >
        {modal?.tipo === 'conciliar' && (
          <FormularioConciliar cuenta={modal.cuenta} onListo={listo} onError={fallo} />
        )}
      </Modal>

      <Toast message={toast?.message} variant={toast?.variant} onDismiss={() => setToast(null)} />
    </div>
  )
}
