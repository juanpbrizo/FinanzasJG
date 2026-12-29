import { useState } from 'react'
import Button from '../../../components/ui/Button'
import Input from '../../../components/ui/Input'
import SelectorTag from '../../../components/SelectorTag'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import { tagsDePlantilla } from '@finanzasjg/core/tags/tags'

const FRECUENCIAS = ['MENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL']

/**
 * SuscripcionesForm: Formulario para crear/editar suscripciones.
 *
 * El estado se inicializa al montar, asi que en edicion hay que pasarle un
 * `key` distinto por suscripcion para que se remonte y precargue los valores.
 */
export default function SuscripcionesForm({
  tarjetas,
  categorias,
  suscripcionInicial,
  onSubmit,
  onCancel,
  isLoading,
}) {
  const esEdicion = Boolean(suscripcionInicial)
  const [nombre, setNombre] = useState(suscripcionInicial?.nombre || '')
  const [monto, setMonto] = useState(suscripcionInicial?.monto ?? '')
  const [moneda, setMoneda] = useState(suscripcionInicial?.moneda || 'ARS')
  const [tarjetaId, setTarjetaId] = useState(suscripcionInicial?.tarjeta_id || '')
  const [categoriaId, setCategoriaId] = useState(suscripcionInicial?.categoria_plantilla_id || '')
  const [frecuencia, setFrecuencia] = useState(suscripcionInicial?.frecuencia || 'MENSUAL')
  const [mesCobro, setMesCobro] = useState(suscripcionInicial?.mes_cobro_anual ?? '')
  const [diaVencimiento, setDiaVencimiento] = useState(suscripcionInicial?.dia_vencimiento ?? '1')
  const [error, setError] = useState('')
  const sinFondos = useSinFondos()
  const { data: plantilla } = useFondosPlantilla()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!nombre.trim()) {
      setError('El nombre de la suscripción es obligatorio')
      return
    }

    if (!monto || parseFloat(monto) <= 0) {
      setError('El monto debe ser mayor a 0')
      return
    }

    if (!tarjetaId) {
      setError('Seleccioná una tarjeta')
      return
    }

    if (!frecuencia || !FRECUENCIAS.includes(frecuencia)) {
      setError('Frecuencia inválida')
      return
    }

    if (frecuencia === 'ANUAL' && (!mesCobro || mesCobro < 1 || mesCobro > 12)) {
      setError('Las suscripciones anuales requieren un mes de cobro (1-12)')
      return
    }

    if (!diaVencimiento || diaVencimiento < 1 || diaVencimiento > 31) {
      setError('El día de vencimiento debe ser un número entre 1 y 31')
      return
    }

    if (!categoriaId) {
      setError('Elegí la categoría del presupuesto donde se cobrará la suscripción')
      return
    }

    try {
      const payload = {
        nombre: nombre.trim(),
        monto: parseFloat(monto),
        moneda,
        tarjeta_id: tarjetaId,
        categoria_plantilla_id: categoriaId,
        frecuencia,
        mes_cobro_anual: frecuencia === 'ANUAL' ? parseInt(mesCobro, 10) : null,
        dia_vencimiento: parseInt(diaVencimiento, 10),
      }

      await onSubmit(payload)

      // Limpia el formulario si es creación
      if (!esEdicion) {
        setNombre('')
        setMonto('')
        setMoneda('ARS')
        setTarjetaId('')
        setCategoriaId('')
        setFrecuencia('MENSUAL')
        setMesCobro('')
        setDiaVencimiento('1')
      }
    } catch (err) {
      setError(err?.message || 'Error al guardar la suscripción')
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div>
        <label className="block text-sm font-medium text-slate-900">Nombre del servicio</label>
        <Input
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej: Netflix, Spotify, etc"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="suscripcion-monto" className="block text-sm font-medium text-slate-900">
            Monto
          </label>
          <div className="flex gap-2">
            <select
              aria-label="Moneda"
              value={moneda}
              onChange={(e) => setMoneda(e.target.value)}
              className="rounded-md border-0 px-2 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300"
            >
              <option value="ARS">$</option>
              <option value="USD">USD</option>
            </select>
            <Input
              id="suscripcion-monto"
              type="number"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder={moneda === 'USD' ? '9,99' : '10000'}
              step="0.01"
            />
          </div>
          {moneda === 'USD' && (
            <p className="mt-1 text-xs text-slate-500">
              Cada mes se pasa a pesos con el dólar tarjeta (o el oficial) de Ajustes.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-900">Día de vencimiento</label>
          <Input
            type="number"
            value={diaVencimiento}
            onChange={(e) => setDiaVencimiento(e.target.value)}
            min="1"
            max="31"
            placeholder="1"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-900">Tarjeta</label>
        <select
          value={tarjetaId}
          onChange={(e) => setTarjetaId(e.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-500 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        >
          <option value="">Selecciona una tarjeta</option>
          {tarjetas?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-900">Frecuencia</label>
          <select
            value={frecuencia}
            onChange={(e) => setFrecuencia(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          >
            {FRECUENCIAS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        {frecuencia === 'ANUAL' && (
          <div>
            <label className="block text-sm font-medium text-slate-900">Mes de cobro</label>
            <Input
              type="number"
              value={mesCobro}
              onChange={(e) => setMesCobro(e.target.value)}
              min="1"
              max="12"
              placeholder="6"
            />
          </div>
        )}
      </div>

      {sinFondos && (
        <SelectorTag
          id="suscripcion-tag"
          tags={tagsDePlantilla(plantilla, suscripcionInicial?.categoria_plantilla_id)}
          value={categoriaId}
          onChange={setCategoriaId}
        />
      )}

      {!sinFondos && (!categorias || categorias.length === 0) && (
        <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">
          Primero creá una categoría en Configuración: la suscripción se cobra dentro de ella.
        </p>
      )}

      {!sinFondos && categorias && categorias.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-slate-900">Categoría</label>
          <select
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-500 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          >
            <option value="">Elegí dónde se cobra en el presupuesto</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.fondo_nombre})
              </option>
            ))}
          </select>
        </div>
      )}

      {error && <div className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>}

      <div className="flex gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} className="w-full">
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isLoading} className="w-full">
          {isLoading
            ? esEdicion
              ? 'Actualizando...'
              : 'Creando...'
            : esEdicion
              ? 'Guardar cambios'
              : 'Crear suscripción'}
        </Button>
      </div>
    </form>
  )
}
