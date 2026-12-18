import { formatCurrency } from '@finanzasjg/core/formatters'
import { formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { TIPOS_CUENTA } from '@finanzasjg/core/cuentas/conciliar'

export const enMoneda = (moneda: string, monto: number) =>
  moneda === 'USD' ? formatUsd(monto) : formatCurrency(monto)

export const nombreTipoCuenta = (tipo: string) =>
  TIPOS_CUENTA.find((t) => t.valor === tipo)?.etiqueta ?? tipo
