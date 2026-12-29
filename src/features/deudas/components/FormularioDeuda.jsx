import { useState } from 'react'
import { useCrearDeuda, useEliminarDeuda, useRenombrarDeuda } from '@finanzasjg/core/deudas/hooks'
import Button from '../../../components/ui/Button'
import { useConfirm } from '../../../components/ui/confirmContext'
import Input from '../../../components/ui/Input'
import CamposDeuda from './CamposDeuda'

/** Alta de una deuda (sola o de un fondo que ya existe) y cambio de nombre. */
export default function FormularioDeuda({ deuda, fondo, onListo }) {
  const confirm = useConfirm()
  const crear = useCrearDeuda()
  const renombrar = useRenombrarDeuda()
  const eliminar = useEliminarDeuda()
  const [nombre, setNombre] = useState(deuda?.nombre ?? fondo?.nombre ?? '')
  const [debe, setDebe] = useState({ moneda: 'ARS', monto: '' })
  const [error, setError] = useState(null)
  const ocupado = crear.isPending || renombrar.isPending || eliminar.isPending

  const enviar = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      if (deuda) await renombrar.mutateAsync({ id: deuda.id, nombre })
      else
        await crear.mutateAsync({
          nombre,
          moneda: debe.moneda,
          monto: Number(debe.monto),
          fondoPlantillaId: fondo?.id,
        })
      onListo(deuda ? 'Deuda actualizada' : 'Deuda cargada')
    } catch (err) {
      setError(err?.message ?? 'No se pudo guardar')
    }
  }

  const borrar = async () => {
    const ok = await confirm({
      titulo: 'Eliminar deuda',
      mensaje: `¿Eliminar "${deuda.nombre}"? Los pagos que ya hiciste quedan en sus meses y no te devuelven plata.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await eliminar.mutateAsync(deuda.id)
      onListo('Deuda eliminada')
    } catch (err) {
      setError(err?.message ?? 'No se pudo eliminar')
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Input
        id="deuda-nombre"
        label="A quién o qué le debés"
        placeholder="Ej: Préstamo del banco"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        autoFocus={!fondo}
      />
      {!deuda && (
        <>
          <CamposDeuda valor={debe} onChange={setDebe} />
          <p className="text-xs text-slate-500">
            Cargarla no descuenta plata del mes: solo la descuentan los pagos. Las cuotas de tus
            tarjetas no van acá, porque se contarían dos veces.
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3 pt-2">
        {deuda && (
          <Button variant="danger" onClick={borrar} disabled={ocupado}>
            Eliminar
          </Button>
        )}
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Guardando...' : deuda ? 'Guardar cambios' : 'Cargar deuda'}
        </Button>
      </div>
    </form>
  )
}
