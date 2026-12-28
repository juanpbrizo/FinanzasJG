import { formatCurrency } from '@finanzasjg/core/formatters'

/** "$ 1.234" en vez de "$ 1.234,50", para resúmenes donde los centavos molestan. */
export const sinCentavos = (n: number) => formatCurrency(n).replace(/,\d\d$/, '')
