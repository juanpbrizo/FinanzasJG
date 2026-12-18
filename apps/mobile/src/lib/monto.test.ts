import { describe, expect, it } from 'vitest'
import { leerMonto } from './monto'

describe('leerMonto', () => {
  it('entiende coma decimal y punto de miles', () => {
    expect(leerMonto('1.234,56')).toBe(1234.56)
    expect(leerMonto('1234,5')).toBe(1234.5)
    expect(leerMonto('1.234')).toBe(1234)
    expect(leerMonto('12.500.000')).toBe(12500000)
  })
  it('entiende punto decimal sin coma', () => {
    expect(leerMonto('1234.56')).toBe(1234.56)
    expect(leerMonto(' 800 ')).toBe(800)
  })
  it('devuelve NaN si no hay numero', () => {
    expect(leerMonto('')).toBeNaN()
    expect(leerMonto('abc')).toBeNaN()
  })
})
