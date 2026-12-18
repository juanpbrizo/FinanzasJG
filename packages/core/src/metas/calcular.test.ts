import { describe, expect, it } from 'vitest'
import { calcularMeta } from './calcular'

describe('calcularMeta', () => {
  it('reparte lo que falta en los meses que quedan', () => {
    const m = calcularMeta({
      objetivo: 100000,
      acumulado: 40000,
      fecha: '2027-06-01',
      aporteMensual: 10000,
      hoy: '2026-12-18',
    })
    expect(m.faltan).toBe(60000)
    expect(m.porcentaje).toBe(40)
    expect(m.mesesRestantes).toBe(6)
    expect(m.aporteSugerido).toBe(10000)
    expect(m.mesesAlRitmo).toBe(6)
    expect(m.vencida).toBe(false)
  })
  it('sin fecha solo proyecta al ritmo actual', () => {
    const m = calcularMeta({ objetivo: 1000, acumulado: 100, aporteMensual: 0, hoy: '2026-12-18' })
    expect(m.aporteSugerido).toBeNull()
    expect(m.mesesAlRitmo).toBeNull()
  })
  it('marca vencida si paso la fecha sin llegar', () => {
    const m = calcularMeta({
      objetivo: 1000,
      acumulado: 100,
      fecha: '2026-10-01',
      hoy: '2026-12-18',
    })
    expect(m.vencida).toBe(true)
    expect(m.aporteSugerido).toBe(900)
  })
  it('alcanzada cuando se llego, aunque se pase', () => {
    const m = calcularMeta({
      objetivo: 1000,
      acumulado: 1200,
      fecha: '2027-01-01',
      hoy: '2026-12-18',
    })
    expect(m.alcanzada).toBe(true)
    expect(m.porcentaje).toBe(100)
    expect(m.aporteSugerido).toBeNull()
  })
})
