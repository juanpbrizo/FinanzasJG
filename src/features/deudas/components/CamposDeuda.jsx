import Input from '../../../components/ui/Input'
import Selector from '../../ahorro/components/Selector'

/** Cuánto se debe y en qué moneda. `valor` es { moneda, monto }. */
export default function CamposDeuda({ valor, onChange, prefijo = 'deuda' }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Selector
        id={`${prefijo}-moneda`}
        label="Moneda"
        value={valor.moneda}
        onChange={(e) => onChange({ ...valor, moneda: e.target.value })}
      >
        <option value="ARS">Pesos</option>
        <option value="USD">Dólares</option>
      </Selector>
      <Input
        id={`${prefijo}-debe`}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        label={`Cuánto debés hoy (${valor.moneda === 'USD' ? 'USD' : '$'})`}
        placeholder="0,00"
        value={valor.monto}
        onChange={(e) => onChange({ ...valor, monto: e.target.value })}
      />
    </div>
  )
}
