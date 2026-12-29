/** Porcentaje a partir del cual un fondo se marca en alerta. */
export const UMBRAL_ALERTA = 80

export type NivelFondo = 'ok' | 'alerta' | 'excedido'

/** Lo minimo de un fondo mensual que hace falta para calcular su consumo. */
export interface FondoConMovimientos {
  monto_presupuestado?: number | string | null
  /** Era un fondo de ahorro y ahora es un frasco: queda solo como historial. */
  convertido?: boolean | null
  /** Línea automática «Servicios fijos»: su presupuesto es siempre lo gastado. */
  de_servicios?: boolean | null
  categorias_mensuales?: { movimientos?: { monto: number | string | null }[] | null }[] | null
}

/**
 * Fondos que reciben plata y gastos (sin los que pasaron a ser frascos ni la línea
 * automática de servicios).
 * `conservarId` deja uno igual: el del gasto que se esta editando.
 */
export function fondosVigentes<
  F extends { id?: string; convertido?: boolean | null; de_servicios?: boolean | null },
>(fondos: F[] | null | undefined, conservarId?: string | null): F[] {
  return (fondos ?? []).filter((f) => (!f.convertido && !f.de_servicios) || f.id === conservarId)
}

/** Suma lo gastado en un fondo a partir de sus categorias y movimientos. */
export function gastoDelFondo(fondo: FondoConMovimientos | null | undefined): number {
  return (fondo?.categorias_mensuales ?? []).reduce(
    (total: number, cat) =>
      total + (cat.movimientos ?? []).reduce((s: number, mov) => s + (Number(mov.monto) || 0), 0),
    0,
  )
}

/**
 * Estado de consumo de un fondo.
 * nivel: 'ok' (menos del 80 %), 'alerta' (80 % a 100 %) o 'excedido' (mas del 100 %).
 * Un fondo sin presupuesto pero con gastos cuenta como excedido.
 */
export function estadoFondo(fondo: FondoConMovimientos | null | undefined) {
  const gastado = gastoDelFondo(fondo)
  const presupuesto = Number(fondo?.monto_presupuestado) || 0
  const porcentaje = presupuesto > 0 ? (gastado / presupuesto) * 100 : gastado > 0 ? Infinity : 0
  let nivel: NivelFondo = 'ok'
  if (fondo?.de_servicios) nivel = 'ok'
  else if (porcentaje > 100) nivel = 'excedido'
  else if (porcentaje >= UMBRAL_ALERTA) nivel = 'alerta'
  return { gastado, presupuesto, disponible: presupuesto - gastado, porcentaje, nivel }
}

/** Fondos en alerta o excedidos, primero los mas pasados. */
export function fondosEnAlerta<F extends FondoConMovimientos>(fondos: F[] | null | undefined) {
  return fondosVigentes(fondos)
    .map((fondo) => ({ fondo, ...estadoFondo(fondo) }))
    .filter((e) => e.nivel !== 'ok')
    .sort((a, b) => b.porcentaje - a.porcentaje)
}

const ORDEN_NIVEL: Record<NivelFondo, number> = { ok: 0, alerta: 1, excedido: 2 }

/**
 * Si sumar `monto` al fondo lo hace subir de nivel (a alerta o a excedido),
 * devuelve el estado nuevo; si no cambia, null. Sirve para avisar una sola vez
 * en el momento en que se cruza el umbral, no en cada gasto.
 */
export function cruceDeUmbral(fondo: FondoConMovimientos | null | undefined, monto: number) {
  if (fondo?.de_servicios) return null
  const antes = estadoFondo(fondo)
  const gastado = antes.gastado + (Number(monto) || 0)
  const presupuesto = antes.presupuesto
  const porcentaje = presupuesto > 0 ? (gastado / presupuesto) * 100 : gastado > 0 ? Infinity : 0
  let nivel: NivelFondo = 'ok'
  if (porcentaje > 100) nivel = 'excedido'
  else if (porcentaje >= UMBRAL_ALERTA) nivel = 'alerta'
  if (ORDEN_NIVEL[nivel] <= ORDEN_NIVEL[antes.nivel]) return null
  return { nivel, porcentaje, gastado, presupuesto, disponible: presupuesto - gastado }
}
