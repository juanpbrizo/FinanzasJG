import { describe, expect, it } from 'vitest'
import { cuentasDelMes } from './cuentasDelMes'

describe('cuentasDelMes', () => {
  it('disponible suma el arrastre y sin asignar descuenta los fondos', () => {
    const c = cuentasDelMes({
      total_ingresos: 6108000,
      saldo_arrastrado: '4354398.10',
      total_presupuestado: 5350000,
      total_gastado: 1163262.08,
      arrastre_desde: '2026-12-01',
    })
    expect(c.disponible).toBe(10462398.1)
    expect(c.sinAsignar).toBe(5112398.1)
    expect(c.quedaGastar).toBe(4186737.92)
    expect(c.origenArrastre).toBe('diciembre')
  })

  it('sin asignar es negativo si se repartio de mas', () => {
    const c = cuentasDelMes({ total_ingresos: 100, total_presupuestado: 150 })
    expect(c.sinAsignar).toBe(-50)
    expect(c.origenArrastre).toBe('meses anteriores')
  })

  it('sin resumen da todo en cero', () => {
    expect(cuentasDelMes(null)).toMatchObject({ disponible: 0, sinAsignar: 0, quedaGastar: 0 })
  })
})
