import { useState } from 'react'
import {
  useActualizarFrasco,
  useCrearFrasco,
  useEliminarFrasco,
} from '@finanzasjg/core/frascos/hooks'
import Button from '../../../components/ui/Button'
import { useConfirm } from '../../../components/ui/confirmContext'
import Input from '../../../components/ui/Input'
import Selector from './Selector'

const aNumero = (texto) => (texto === '' ? null : Number(texto))

/** Alta y edición de un frasco. */
export default function FormularioFrasco({ frasco, onListo }) {
  const confirm = useConfirm()
  const crear = useCrearFrasco()
  const actualizar = useActualizarFrasco()
  const eliminar = useEliminarFrasco()
  const [datos, setDatos] = useState({
    nombre: frasco?.nombre ?? '',
    moneda: frasco?.moneda ?? 'ARS',
    tope: String(frasco?.tope ?? ''),
    // input type="month" trabaja con "YYYY-MM".
    mes: frasco?.fecha?.slice(0, 7) ?? '',
    saldoInicial: '',
    automatico: Boolean(frasco?.aporteAutomatico),
    aporte: String(frasco?.aporteAutomatico ?? ''),
  })
  const [error, setError] = useState(null)
  const cambiar = (e) => setDatos((d) => ({ ...d, [e.target.name]: e.target.value }))
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending
  const simbolo = datos.moneda === 'USD' ? 'USD' : '$'

  const enviar = async (e) => {
    e.preventDefault()
    setError(null)
    const comun = {
      nombre: datos.nombre,
      tope: aNumero(datos.tope),
      fecha: datos.mes ? `${datos.mes}-01` : null,
      aporteAutomatico: datos.automatico ? Number(datos.aporte) : null,
    }
    try {
      if (frasco) await actualizar.mutateAsync({ id: frasco.id, datos: comun })
      else
        await crear.mutateAsync({
          ...comun,
          moneda: datos.moneda,
          saldoInicial: Number(datos.saldoInicial || 0),
        })
      onListo(frasco ? 'Frasco actualizado' : 'Frasco creado')
    } catch (err) {
      setError(err?.message ?? 'No se pudo guardar')
    }
  }

  const borrar = async () => {
    const ok = await confirm({
      titulo: 'Eliminar frasco',
      mensaje: `¿Eliminar "${frasco.nombre}"? Los meses en los que guardaste plata no cambian.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await eliminar.mutateAsync(frasco.id)
      onListo('Frasco eliminado')
    } catch (err) {
      setError(err?.message ?? 'No se pudo eliminar')
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Input
        id="frasco-nombre"
        name="nombre"
        label="Para qué es"
        placeholder="Ej: Mudanza, Teléfono"
        value={datos.nombre}
        onChange={cambiar}
        autoFocus={!frasco}
      />
      <div className="grid grid-cols-2 gap-3">
        <Selector
          id="frasco-moneda"
          name="moneda"
          label="Moneda"
          value={datos.moneda}
          onChange={cambiar}
          disabled={Boolean(frasco)}
        >
          <option value="ARS">Pesos</option>
          <option value="USD">Dólares</option>
        </Selector>
        <Input
          id="frasco-tope"
          name="tope"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          label={`Tope (${simbolo})`}
          placeholder="Cuánto querés juntar"
          value={datos.tope}
          onChange={cambiar}
        />
      </div>
      <Input
        id="frasco-mes"
        name="mes"
        type="month"
        label="Para cuándo (opcional)"
        value={datos.mes}
        onChange={cambiar}
      />
      {!frasco && (
        <div>
          <Input
            id="frasco-inicial"
            name="saldoInicial"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            label="Plata que ya tenías ahorrada (opcional)"
            value={datos.saldoInicial}
            onChange={cambiar}
          />
          <p className="mt-1 text-xs text-slate-500">No se descuenta de lo disponible del mes.</p>
        </div>
      )}
      <Selector
        id="frasco-modo"
        label="Cómo se llena"
        value={datos.automatico ? 'automatico' : 'manual'}
        onChange={(e) => setDatos((d) => ({ ...d, automatico: e.target.value === 'automatico' }))}
      >
        <option value="manual">A mano, cuando yo quiera</option>
        <option value="automatico">Solo, al armar cada mes</option>
      </Selector>
      {datos.automatico && (
        <div>
          <Input
            id="frasco-aporte"
            name="aporte"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            label={`Monto por mes (${simbolo})`}
            value={datos.aporte}
            onChange={cambiar}
          />
          <p className="mt-1 text-xs text-slate-500">
            Empieza la próxima vez que armes un mes. Si ese mes no alcanza, queda pendiente y te
            avisa.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3 pt-2">
        {frasco && (
          <Button variant="danger" onClick={borrar} disabled={ocupado}>
            Eliminar
          </Button>
        )}
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Guardando...' : frasco ? 'Guardar cambios' : 'Crear frasco'}
        </Button>
      </div>
    </form>
  )
}
