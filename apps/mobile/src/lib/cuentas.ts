import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { TIPOS_CUENTA } from '@finanzasjg/core/cuentas/conciliar'

export const enMoneda = formatEnMoneda

export const nombreTipoCuenta = (tipo: string) =>
  TIPOS_CUENTA.find((t) => t.valor === tipo)?.etiqueta ?? tipo
