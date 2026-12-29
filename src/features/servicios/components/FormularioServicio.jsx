import { useState } from 'react'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { mesesParaElegir } from '@finanzasjg/core/servicios/calcular'
import { useActualizarServicio, useCrearServicio } from '@finanzasjg/core/servicios/hooks'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import Selector from '../../ahorro/components/Selector'

/** Monto, moneda y desde qué mes vale. Se usa al crear y al cambiar el monto. */
export function CamposMonto({ datos, cambiar, ayuda, ...props }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Input
          id="servicio-monto"
          name="monto"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          label="Monto por mes"
          value={datos.monto}
          onChange={cambiar}
          {...props}
        />
        <Selector
          id="servicio-moneda"
          name="moneda"
          label="Moneda"
          value={datos.moneda}
          onChange={cambiar}
        >
          <option value="ARS">Pesos</option>
          <option value="USD">Dólares</option>
        </Selector>
      </div>
      {datos.moneda === 'USD' && (
        <p className="text-xs text-slate-500">
          Cada mes se pasa a pesos con el dólar oficial. Si pagaste otro valor, corregí el cobro de
          ese mes.
        </p>
      )}
      <div>
        <Selector
          id="servicio-desde"
          name="desde"
          label="Desde qué mes"
          value={datos.desde}
          onChange={cambiar}
        >
          {mesesParaElegir(periodoActual()).map((mes) => (
            <option key={mes} value={mes}>
              {formatMonthLabel(mes)}
            </option>
          ))}
        </Selector>
        <p className="mt-1 text-xs text-slate-500">{ayuda}</p>
      </div>
    </>
  )
}

/** Alta y edición de un servicio que no se paga con tarjeta. */
export default function FormularioServicio({ servicio, medioPago, onListo }) {
  const crear = useCrearServicio()
  const actualizar = useActualizarServicio()
  const { data: cuentas } = useSaldosCuentas()
  const { data: fondos } = useFondosPlantilla()
  const [datos, setDatos] = useState({
    nombre: servicio?.nombre ?? '',
    monto: '',
    moneda: 'ARS',
    desde: periodoActual(),
    dia: String(servicio?.dia ?? 1),
    cuentaId: servicio?.cuentaId ?? '',
    categoriaId: servicio?.categoriaId ?? '',
  })
  const [error, setError] = useState(null)
  const cambiar = (e) => setDatos((d) => ({ ...d, [e.target.name]: e.target.value }))
  const ocupado = crear.isPending || actualizar.isPending

  const enviar = async (e) => {
    e.preventDefault()
    setError(null)
    const comun = {
      nombre: datos.nombre,
      dia: Number(datos.dia),
      medioPago,
      cuentaId: datos.cuentaId || null,
      categoriaId: datos.categoriaId || null,
    }
    try {
      if (servicio) await actualizar.mutateAsync({ id: servicio.id, datos: comun })
      else
        await crear.mutateAsync({
          ...comun,
          monto: Number(datos.monto),
          moneda: datos.moneda,
          desde: datos.desde,
        })
      onListo(servicio ? 'Servicio actualizado' : 'Servicio creado')
    } catch (err) {
      setError(err?.message ?? 'No se pudo guardar')
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Input
        id="servicio-nombre"
        name="nombre"
        label="Nombre"
        placeholder="Ej: Alquiler, Luz, Expensas"
        value={datos.nombre}
        onChange={cambiar}
      />
      {!servicio && (
        <CamposMonto
          datos={datos}
          cambiar={cambiar}
          ayuda="Se descuenta al armar cada mes. Si el mes ya está armado, se descuenta ahora."
        />
      )}
      <Input
        id="servicio-dia"
        name="dia"
        type="number"
        inputMode="numeric"
        min="1"
        max="31"
        label="Día en que se paga"
        value={datos.dia}
        onChange={cambiar}
      />
      {cuentas?.length > 0 && (
        <Selector
          id="servicio-cuenta"
          name="cuentaId"
          label="De qué cuenta sale (opcional)"
          value={datos.cuentaId}
          onChange={cambiar}
        >
          <option value="">Sin cuenta</option>
          {cuentas
            .filter((c) => c.activa || c.id === datos.cuentaId)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
        </Selector>
      )}
      {fondos?.length > 0 && (
        <div>
          <Selector
            id="servicio-categoria"
            name="categoriaId"
            label="De qué fondo se descuenta"
            value={datos.categoriaId}
            onChange={cambiar}
          >
            <option value="">Ninguno: línea «Servicios fijos»</option>
            {fondos.map((fondo) => (
              <optgroup key={fondo.id} label={fondo.nombre}>
                {(fondo.categorias_plantilla ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </optgroup>
            ))}
          </Selector>
          <p className="mt-1 text-xs text-slate-500">
            {datos.categoriaId
              ? 'Usa parte del presupuesto de ese fondo.'
              : 'Baja directamente lo que tenés sin asignar.'}
          </p>
        </div>
      )}
      {servicio && (
        <p className="text-xs text-slate-500">
          Estos cambios valen para los próximos cobros. El de este mes se corrige desde Mes.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={ocupado} className="w-full">
        {ocupado ? 'Guardando...' : servicio ? 'Guardar cambios' : 'Crear servicio'}
      </Button>
    </form>
  )
}
