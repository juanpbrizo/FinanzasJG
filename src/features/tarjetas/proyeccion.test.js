import { describe, it, expect } from 'vitest'
import { montoCuota, montoCuotaTeorico } from './proyeccion'

describe('montoCuotaTeorico', () => {
  it('la última cuota absorbe el redondeo', () => {
    const cuotas = [1, 2, 3].map((n) => montoCuotaTeorico(100, 3, n))
    expect(cuotas).toEqual([33.33, 33.33, 33.34])
    expect(cuotas.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2)
  })

  it('cuota única = total', () => {
    expect(montoCuotaTeorico(1234.56, 1, 1)).toBe(1234.56)
  })
})

describe('montoCuota con saldo recalculado', () => {
  const compra = {
    monto_total: 300,
    cantidad_cuotas: 3,
    saldo_recalculado: 100,
    recalculo_desde_cuota: 2,
  }

  it('las cuotas anteriores al recálculo mantienen el monto original', () => {
    expect(montoCuota(compra, 1)).toBe(100)
  })

  it('el saldo nuevo se reparte desde la cuota indicada', () => {
    expect(montoCuota(compra, 2)).toBe(50)
    expect(montoCuota(compra, 3)).toBe(50)
  })

  it('sin recálculo usa el monto teórico', () => {
    expect(montoCuota({ monto_total: 100, cantidad_cuotas: 3 }, 3)).toBe(33.34)
  })
})
