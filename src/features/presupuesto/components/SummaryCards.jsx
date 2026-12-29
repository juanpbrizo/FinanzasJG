import { formatCurrency } from '@finanzasjg/core/formatters'
import { cuentasDelMes } from '@finanzasjg/core/presupuesto/cuentasDelMes'

function SummaryCard({ label, value, variant = 'default', detalle }) {
  const variantClass = {
    default: 'bg-white text-slate-900',
    highlight: 'bg-emerald-50 text-emerald-900',
    warning: 'bg-amber-50 text-amber-900',
    danger: 'bg-red-50 text-red-900',
  }[variant]

  return (
    <div className={`rounded-lg ${variantClass} p-4 shadow-sm ring-1 ring-slate-200`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-bold">{formatCurrency(value)}</p>
      {detalle && <p className="mt-1 text-xs text-slate-600">{detalle}</p>}
    </div>
  )
}

/** De dónde sale lo disponible. */
function detalleDisponible(m) {
  if (m.arrastre <= 0 && !m.apartado && !m.pagadoDeudas) return 'Tus ingresos del mes'
  let detalle = `${formatCurrency(m.ingresos)} de ingresos`
  if (m.arrastre > 0)
    detalle += ` + ${formatCurrency(m.arrastre)} que te quedó de ${m.origenArrastre}`
  if (m.apartado > 0) detalle += ` − ${formatCurrency(m.apartado)} que guardaste o invertiste`
  if (m.apartado < 0)
    detalle += ` + ${formatCurrency(-m.apartado)} que sacaste de ahorros o inversiones`
  if (m.pagadoDeudas > 0) detalle += ` − ${formatCurrency(m.pagadoDeudas)} que pagaste de deudas`
  return detalle
}

/** Sin fondos el numero que importa es uno solo: la plata que queda. */
function TarjetasSinFondos({ m }) {
  const guardado = m.apartado + m.guardadoEnFondos
  return (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
      <SummaryCard
        label={m.sinAsignar < 0 ? 'Te pasaste por' : 'Plata disponible'}
        value={Math.abs(m.sinAsignar)}
        variant={m.sinAsignar < 0 ? 'danger' : 'highlight'}
        detalle="Lo que te queda para gastar o guardar"
      />
      <SummaryCard
        label="Ingresos"
        value={m.ingresos}
        detalle={
          m.arrastre > 0
            ? `Más ${formatCurrency(m.arrastre)} que te quedó de ${m.origenArrastre}`
            : 'Lo que entró este mes'
        }
      />
      <SummaryCard
        label="Gastado"
        value={m.gastado}
        detalle={
          m.pagadoDeudas > 0
            ? `Más ${formatCurrency(m.pagadoDeudas)} que pagaste de deudas`
            : 'Todos los gastos del mes'
        }
      />
      <SummaryCard
        label={guardado < 0 ? 'Sacaste de lo guardado' : 'Guardado'}
        value={Math.abs(guardado)}
        detalle={
          m.guardadoEnFondos > 0
            ? `${formatCurrency(m.guardadoEnFondos)} siguen en tus fondos de ahorro o inversión`
            : 'Lo que apartaste este mes'
        }
      />
    </div>
  )
}

export default function SummaryCards({ resumen }) {
  if (!resumen) return null

  const m = cuentasDelMes(resumen)
  if (m.sinFondos) return <TarjetasSinFondos m={m} />

  const variante = m.sinAsignar === 0 ? 'highlight' : m.sinAsignar > 0 ? 'warning' : 'danger'

  return (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
      <SummaryCard label="Dinero disponible" value={m.disponible} detalle={detalleDisponible(m)} />
      <SummaryCard
        label="Repartido en fondos"
        value={m.enFondos}
        detalle="Lo que separaste para cada fondo"
      />
      <SummaryCard
        label={m.sinAsignar < 0 ? 'Repartiste de más' : 'Sin asignar'}
        value={Math.abs(m.sinAsignar)}
        variant={variante}
        detalle="Disponible menos lo repartido en fondos"
      />
      <SummaryCard
        label="Gastado"
        value={m.gastado}
        detalle={
          m.quedaGastar < 0
            ? `Te pasaste por ${formatCurrency(-m.quedaGastar)}`
            : `Quedan ${formatCurrency(m.quedaGastar)} en los fondos`
        }
      />
    </div>
  )
}
