import { formatMonthLabel } from '../formatters'

export interface ResumenMes {
  total_ingresos?: number | string | null
  total_presupuestado?: number | string | null
  total_gastado?: number | string | null
  /** Todo lo que se aparto: frascos y pagos de deudas. */
  total_apartado?: number | string | null
  /** La parte de lo apartado que fue a pagar deudas. */
  total_pagado_deudas?: number | string | null
  saldo_arrastrado?: number | string | null
  arrastre_desde?: string | null
}

const centavos = (n: number) => Math.round(n * 100) / 100

/**
 * La cuenta que muestra el resumen del mes, para que app y web digan lo mismo:
 *   disponible  = ingresos + lo que vino del mes anterior - lo apartado
 *                 (guardado en frascos, invertido y pagado de deudas)
 *   sinAsignar  = disponible - lo repartido en fondos
 *   quedaGastar = lo repartido en fondos - lo gastado
 */
export function cuentasDelMes(resumen: ResumenMes | null | undefined) {
  const ingresos = Number(resumen?.total_ingresos ?? 0)
  const arrastre = Number(resumen?.saldo_arrastrado ?? 0)
  const enFondos = Number(resumen?.total_presupuestado ?? 0)
  const gastado = Number(resumen?.total_gastado ?? 0)
  const apartado = Number(resumen?.total_apartado ?? 0)
  const pagadoDeudas = Number(resumen?.total_pagado_deudas ?? 0)
  const disponible = centavos(ingresos + arrastre - apartado)
  return {
    ingresos,
    arrastre,
    /** De donde viene el arrastre: "diciembre", o "meses anteriores" si no se sabe. */
    origenArrastre: resumen?.arrastre_desde
      ? formatMonthLabel(resumen.arrastre_desde).split(' ')[0]
      : 'meses anteriores',
    /** Guardado en frascos o invertido este mes; negativo si se saco mas de lo que se puso. */
    apartado: centavos(apartado - pagadoDeudas),
    pagadoDeudas,
    disponible,
    enFondos,
    sinAsignar: centavos(disponible - enFondos),
    gastado,
    quedaGastar: centavos(enFondos - gastado),
  }
}
