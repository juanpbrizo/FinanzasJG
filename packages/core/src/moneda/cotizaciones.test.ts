import { describe, expect, it } from 'vitest'
import { aPesos, detalleMoneda, formatUsd, leerDolarApi } from './cotizaciones'

describe('leerDolarApi', () => {
  it('toma el precio de venta y traduce bolsa a MEP', () => {
    expect(
      leerDolarApi([
        { casa: 'oficial', compra: 1400, venta: 1450 },
        { casa: 'bolsa', compra: 1480, venta: 1500.5 },
        { casa: 'tarjeta', venta: '1885' },
        { casa: 'cripto', venta: 1510 },
        { casa: 'blue', venta: null },
      ]),
    ).toEqual({ oficial: 1450, mep: 1500.5, tarjeta: 1885 })
  })
  it('ignora respuestas raras', () => {
    expect(leerDolarApi({ error: 'x' })).toEqual({})
  })
})

describe('aPesos', () => {
  it('redondea a centavos', () => {
    expect(aPesos(9.99, 1450.5)).toBe(14490.5)
    expect(aPesos(0.1, 0.3)).toBe(0.03)
  })
})

describe('detalleMoneda', () => {
  it('describe un gasto en dolares', () => {
    expect(formatUsd(10)).toMatch(/^USD 10,00$/)
    expect(detalleMoneda({ moneda: 'USD', monto_original: 10, cotizacion: 1500 })).toMatch(
      /^USD 10,00 a \$ 1\.500$/,
    )
    expect(detalleMoneda({ moneda: 'ARS' })).toBeNull()
  })
})
