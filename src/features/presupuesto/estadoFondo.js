/** Porcentaje a partir del cual un fondo se marca en alerta. */
export const UMBRAL_ALERTA = 80

/** Suma lo gastado en un fondo a partir de sus categorias y movimientos. */
export function gastoDelFondo(fondo) {
  return (fondo?.categorias_mensuales ?? []).reduce(
    (total, cat) =>
      total + (cat.movimientos ?? []).reduce((s, mov) => s + (Number(mov.monto) || 0), 0),
    0,
  )
}

/**
 * Estado de consumo de un fondo.
 * nivel: 'ok' (menos del 80 %), 'alerta' (80 % a 100 %) o 'excedido' (mas del 100 %).
 * Un fondo sin presupuesto pero con gastos cuenta como excedido.
 */
export function estadoFondo(fondo) {
  const gastado = gastoDelFondo(fondo)
  const presupuesto = Number(fondo?.monto_presupuestado) || 0
  const porcentaje = presupuesto > 0 ? (gastado / presupuesto) * 100 : gastado > 0 ? Infinity : 0
  let nivel = 'ok'
  if (porcentaje > 100) nivel = 'excedido'
  else if (porcentaje >= UMBRAL_ALERTA) nivel = 'alerta'
  return { gastado, presupuesto, disponible: presupuesto - gastado, porcentaje, nivel }
}

/** Fondos en alerta o excedidos, primero los mas pasados. */
export function fondosEnAlerta(fondos) {
  return (fondos ?? [])
    .map((fondo) => ({ fondo, ...estadoFondo(fondo) }))
    .filter((e) => e.nivel !== 'ok')
    .sort((a, b) => b.porcentaje - a.porcentaje)
}
