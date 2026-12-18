import { describe, expect, it } from 'vitest'
import { ajusteParaConciliar, armarTransferencia, totalesPorMoneda } from './conciliar'

describe('ajusteParaConciliar', () => {
  it('suma si en el banco hay mas plata', () => {
    expect(ajusteParaConciliar('c1', 1000, 1250.5, '2026-12-18')).toMatchObject({
      tipo: 'ajuste',
      hacia_cuenta_id: 'c1',
      desde_cuenta_id: null,
      monto: 250.5,
    })
  })
  it('resta si hay menos y no hace nada si coincide', () => {
    expect(ajusteParaConciliar('c1', 1000, 900, '2026-12-18')).toMatchObject({
      desde_cuenta_id: 'c1',
      monto: 100,
    })
    expect(ajusteParaConciliar('c1', 0.1 + 0.2, 0.3, '2026-12-18')).toBeNull()
  })
})

describe('armarTransferencia', () => {
  const ars = { id: 'a', moneda: 'ARS' }
  const usd = { id: 'u', moneda: 'USD' }
  it('entre monedas pide el monto que entra', () => {
    expect(() => armarTransferencia({ desde: ars, hacia: usd, monto: 1500, fecha: 'x' })).toThrow()
    expect(
      armarTransferencia({ desde: ars, hacia: usd, monto: 1500, montoDestino: 1, fecha: 'x' }),
    ).toMatchObject({ monto: 1500, monto_destino: 1 })
  })
  it('no deja transferir a la misma cuenta', () => {
    expect(() => armarTransferencia({ desde: ars, hacia: ars, monto: 1, fecha: 'x' })).toThrow()
  })
})

describe('totalesPorMoneda', () => {
  it('separa pesos y dolares y saltea cuentas inactivas', () => {
    expect(
      totalesPorMoneda([
        { moneda: 'ARS', saldo: 100, activa: true },
        { moneda: 'USD', saldo: 5, activa: true },
        { moneda: 'ARS', saldo: 999, activa: false },
      ]),
    ).toEqual({ ARS: 100, USD: 5 })
  })
})
