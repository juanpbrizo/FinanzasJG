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
  /** Solo si la cuenta usa la app sin fondos. */
  sinFondos?: {
    libre: number | string | null
    guardado_en_fondos?: number | string | null
  } | null
}

const centavos = (n: number) => Math.round(n * 100) / 100

/**
 * La cuenta que muestra el resumen del mes, para que app y web digan lo mismo:
 *   disponible  = ingresos + lo que vino del mes anterior - lo apartado
 *                 (guardado en frascos, invertido y pagado de deudas)
 *   sinAsignar  = disponible - lo repartido en fondos
 *   quedaGastar = lo repartido en fondos - lo gastado
 * Sin fondos no se reparte nada: `sinAsignar` y `quedaGastar` son la plata libre
 * (disponible - gastado - lo que siga en fondos de ahorro o inversion).
 */
export function cuentasDelMes(resumen: ResumenMes | null | undefined) {
  const ingresos = Number(resumen?.total_ingresos ?? 0)
  const arrastre = Number(resumen?.saldo_arrastrado ?? 0)
  const sinFondos = resumen?.sinFondos ?? null
  const enFondos = sinFondos ? 0 : Number(resumen?.total_presupuestado ?? 0)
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
    sinAsignar: sinFondos ? Number(sinFondos.libre ?? 0) : centavos(disponible - enFondos),
    gastado,
    quedaGastar: sinFondos ? Number(sinFondos.libre ?? 0) : centavos(enFondos - gastado),
    /** La cuenta usa la app sin fondos. */
    sinFondos: !!sinFondos,
    /** Sin fondos: lo que sigue en fondos de ahorro o inversion sin convertir. */
    guardadoEnFondos: Number(sinFondos?.guardado_en_fondos ?? 0),
  }
}
