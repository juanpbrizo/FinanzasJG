import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { detalleMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import {
  useEditarCompraCuotas,
  useEliminarCompraCuotas,
  useEstadoComprasCuotas,
} from '@finanzasjg/core/tarjetas/hooks'
import Modal from '../../../components/ui/Modal'
import { useConfirm } from '../../../components/ui/confirmContext'
import CompraCuotasForm from './CompraCuotasForm'

const BOTON_ICONO =
  'rounded-md p-2 text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-100 disabled:opacity-50'

/** Compras en cuotas ya cargadas, con lo pagado y lo que falta. Se editan y borran acá. */
export default function ComprasRegistradas({ compras, tarjetas, fondosPlantilla }) {
  const [editando, setEditando] = useState(null)
  const [error, setError] = useState('')
  const { data: estados } = useEstadoComprasCuotas()
  const editar = useEditarCompraCuotas()
  const eliminar = useEliminarCompraCuotas()
  const confirm = useConfirm()

  if (!compras?.length) return null

  const borrar = async (compra) => {
    setError('')
    const ok = await confirm({
      titulo: 'Borrar compra',
      mensaje: `¿Borrar "${compra.descripcion}" con todas sus cuotas? También se quitan de los gastos de cada mes. No se puede deshacer.`,
      textoConfirmar: 'Borrar',
      peligro: true,
    })
    if (!ok) return
    try {
      await eliminar.mutateAsync(compra.id)
    } catch (err) {
      setError(err.message || 'No se pudo borrar la compra')
    }
  }

  return (
    <>
      <ul
        aria-label="Compras registradas"
        className="divide-y divide-slate-200 overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-slate-200"
      >
        {compras.map((compra) => {
          const estado = estados?.find((e) => e.compra_cuota_id === compra.id)
          const tarjeta = tarjetas?.find((t) => t.id === compra.tarjeta_id)
          return (
            <li key={compra.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{compra.descripcion}</p>
                <p className="text-xs text-slate-500">
                  {tarjeta?.nombre} · {formatCurrency(compra.monto_total)} en{' '}
                  {compra.cantidad_cuotas} {compra.cantidad_cuotas === 1 ? 'cuota' : 'cuotas'}
                </p>
                {detalleMoneda(compra) && (
                  <p className="text-xs text-slate-500">{detalleMoneda(compra)}</p>
                )}
                {estado && (
                  <p className="text-xs text-slate-500">
                    Pagado {formatCurrency(estado.total_pagado_acumulado)} · falta{' '}
                    {formatCurrency(estado.saldo_pendiente)}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  className={BOTON_ICONO}
                  title="Editar compra"
                  onClick={() => setEditando(compra)}
                >
                  <Pencil className="h-4 w-4" />
                  <span className="sr-only">Editar {compra.descripcion}</span>
                </button>
                <button
                  type="button"
                  className={BOTON_ICONO}
                  title="Borrar compra"
                  disabled={eliminar.isPending}
                  onClick={() => borrar(compra)}
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="sr-only">Borrar {compra.descripcion}</span>
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        Una cuota cuenta como pagada cuando marcás como pagado el resumen de la tarjeta, o cuando
        termina su mes.
      </p>
      {error && (
        <p role="alert" className="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <Modal isOpen={Boolean(editando)} onClose={() => setEditando(null)} title="Editar compra">
        {editando && (
          <CompraCuotasForm
            key={editando.id}
            compra={editando}
            tarjetas={tarjetas}
            fondosPlantilla={fondosPlantilla}
            isLoading={editar.isPending}
            onSubmit={async (payload) => {
              await editar.mutateAsync({ compraId: editando.id, payload })
              setEditando(null)
            }}
          />
        )}
      </Modal>
    </>
  )
}
