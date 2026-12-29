import { useState } from 'react'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { CAPITALIZACIONES } from '@finanzasjg/core/inversiones/calcular'
import {
  useActualizarInversion,
  useCrearInversion,
  useEliminarInversion,
} from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import Button from '../../../components/ui/Button'
import { useConfirm } from '../../../components/ui/confirmContext'
import Input from '../../../components/ui/Input'
import Selector from '../../ahorro/components/Selector'
import { MensajeError } from './Controles'

/**
 * Alta y edición de una inversión. `simulada` trae los datos del simulador:
 * su capital se invierte después de crearla, eligiendo de dónde sale.
 */
export default function FormularioInversion({ inversion, simulada, onListo, onEliminada }) {
  const confirm = useConfirm()
  const crear = useCrearInversion()
  const actualizar = useActualizarInversion()
  const eliminar = useEliminarInversion()
  const aporteInicial = inversion?.aporteAutomatico ?? simulada?.aporteMensual ?? null
  const [datos, setDatos] = useState({
    nombre: inversion?.nombre ?? '',
    moneda: inversion?.moneda ?? simulada?.moneda ?? 'ARS',
    tna: String(inversion?.tna ?? simulada?.tna ?? ''),
    capitalizacion: String(inversion?.capitalizacion ?? simulada?.capitalizacion ?? 6),
    capitalInicial: '',
    fechaInicio: hoyLocal(),
    automatico: Boolean(aporteInicial),
    aporte: String(aporteInicial || ''),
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
      tna: datos.tna === '' ? NaN : Number(datos.tna),
      capitalizacion: Number(datos.capitalizacion),
      aporteAutomatico: datos.automatico ? Number(datos.aporte) : null,
    }
    try {
      if (inversion) {
        await actualizar.mutateAsync({ id: inversion.id, datos: comun })
        onListo('Inversión actualizada')
        return
      }
      const capitalInicial = Number(datos.capitalInicial || 0)
      const id = await crear.mutateAsync({
        ...comun,
        moneda: datos.moneda,
        capitalInicial,
        fechaInicio: datos.fechaInicio || hoyLocal(),
      })
      onListo('Inversión creada', id, capitalInicial === 0 ? simulada?.capital : 0)
    } catch (err) {
      setError(err?.message ?? 'No se pudo guardar')
    }
  }

  const borrar = async () => {
    const ok = await confirm({
      titulo: 'Eliminar inversión',
      mensaje: `¿Eliminar "${inversion.nombre}"? Los meses en los que invertiste no cambian.`,
      textoConfirmar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await eliminar.mutateAsync(inversion.id)
      onEliminada()
    } catch (err) {
      setError(err?.message ?? 'No se pudo eliminar')
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Input
        id="inversion-nombre"
        name="nombre"
        label="Nombre"
        placeholder="Ej: Plazo fijo, Acciones"
        value={datos.nombre}
        onChange={cambiar}
        autoFocus={!inversion}
      />
      <div className="grid grid-cols-2 gap-3">
        <Selector
          id="inversion-moneda"
          name="moneda"
          label="Moneda"
          value={datos.moneda}
          onChange={cambiar}
          disabled={Boolean(inversion)}
        >
          <option value="ARS">Pesos</option>
          <option value="USD">Dólares</option>
        </Selector>
        <Input
          id="inversion-tna"
          name="tna"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          label="TNA estimada (%)"
          value={datos.tna}
          onChange={cambiar}
        />
      </div>
      <Selector
        id="inversion-capitalizacion"
        name="capitalizacion"
        label="Cada cuánto se suma el interés"
        value={datos.capitalizacion}
        onChange={cambiar}
      >
        {CAPITALIZACIONES.map(([meses, texto]) => (
          <option key={meses} value={meses}>
            {texto}
          </option>
        ))}
      </Selector>
      {!inversion && (
        <div className="space-y-2">
          <Input
            id="inversion-capital"
            name="capitalInicial"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            label={`Plata que ya tenías invertida (${simbolo}, opcional)`}
            value={datos.capitalInicial}
            onChange={cambiar}
          />
          <p className="text-xs text-slate-500">
            {simulada?.capital > 0
              ? `No se descuenta del mes. Si los ${formatEnMoneda(datos.moneda, simulada.capital)} todavía no los invertiste, dejalo vacío: después elegís de dónde salen.`
              : 'No se descuenta del mes. Si la plata sale de este mes, dejalo vacío y después tocá Invertir.'}
          </p>
          {Number(datos.capitalInicial) > 0 && (
            <Input
              id="inversion-desde"
              name="fechaInicio"
              type="date"
              max={hoyLocal()}
              label="Desde qué día tenías ese monto"
              value={datos.fechaInicio}
              onChange={cambiar}
            />
          )}
        </div>
      )}
      <Selector
        id="inversion-modo"
        label="Aportes"
        value={datos.automatico ? 'automatico' : 'manual'}
        onChange={(e) => setDatos((d) => ({ ...d, automatico: e.target.value === 'automatico' }))}
      >
        <option value="manual">A mano, cuando yo quiera</option>
        <option value="automatico">Solos, al armar cada mes</option>
      </Selector>
      {datos.automatico && (
        <div>
          <Input
            id="inversion-aporte"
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
      <MensajeError>{error}</MensajeError>
      <div className="flex justify-end gap-3 pt-2">
        {inversion && (
          <Button variant="danger" onClick={borrar} disabled={ocupado}>
            Eliminar
          </Button>
        )}
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Guardando...' : inversion ? 'Guardar cambios' : 'Crear inversión'}
        </Button>
      </div>
    </form>
  )
}
