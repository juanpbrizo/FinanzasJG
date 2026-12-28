import { describe, expect, it } from 'vitest'
import { FONDOS_SUGERIDOS, montoSugerido } from './sugeridos'

describe('fondos sugeridos', () => {
  it('los marcados dejan plata sin asignar', () => {
    const suma = FONDOS_SUGERIDOS.filter((f) => f.incluido).reduce((s, f) => s + f.porcentaje, 0)
    expect(suma).toBe(90)
  })

  it('no repite nombres de fondos ni de categorías dentro de un fondo', () => {
    const nombres = FONDOS_SUGERIDOS.map((f) => f.nombre)
    expect(new Set(nombres).size).toBe(nombres.length)
    for (const f of FONDOS_SUGERIDOS) {
      expect(new Set(f.categorias).size).toBe(f.categorias.length)
    }
  })
})

describe('montoSugerido', () => {
  it('redondea hacia abajo a miles', () => {
    expect(montoSugerido(1_234_567, 30)).toBe(370_000)
  })
  it('con ingresos chicos no redondea a cero', () => {
    expect(montoSugerido(5000, 10)).toBe(500)
  })
  it('sin ingreso no propone monto', () => {
    expect(montoSugerido(0, 30)).toBe(0)
    expect(montoSugerido(NaN, 30)).toBe(0)
  })
})
