import { describe, expect, it } from 'vitest'
import { compararConMesesAnteriores, type GastoHistorico } from './comparacion'

const g = (periodo: string, fondo: string, dia: number, monto: number): GastoHistorico => ({
  periodo,
  fondo,
  fecha: `${periodo.slice(0, 8)}${String(dia).padStart(2, '0')}`,
  monto,
})

describe('compararConMesesAnteriores', () => {
  const hoy = new Date(2026, 11, 10)
  const gastos = [
    g('2026-12-01', 'Casa', 5, 30000),
    g('2026-11-01', 'Casa', 3, 20000),
    g('2026-11-01', 'Casa', 25, 40000),
    g('2026-10-01', 'Casa', 15, 90000),
    g('2026-11-01', 'Auto', 8, 10000),
  ]

  it('compara con el mes anterior a la misma altura del mes', () => {
    const casa = compararConMesesAnteriores(gastos, '2026-12-01', hoy).find(
      (f) => f.fondo === 'Casa',
    )!
    expect(casa.actual).toBe(30000)
    expect(casa.anteriorAMismaAltura).toBe(20000)
    expect(casa.anteriorTotal).toBe(60000)
    expect(casa.variacion).toBeCloseTo(50)
  })

  it('promedia solo los meses previos que tienen datos', () => {
    const casa = compararConMesesAnteriores(gastos, '2026-12-01', hoy).find(
      (f) => f.fondo === 'Casa',
    )!
    // Octubre 90.000 y noviembre 60.000; septiembre no tiene datos.
    expect(casa.promedio).toBe(75000)
  })

  it('incluye fondos sin gasto este mes y no inventa variacion sin base', () => {
    const r = compararConMesesAnteriores(gastos, '2026-12-01', hoy)
    const auto = r.find((f) => f.fondo === 'Auto')!
    expect(auto.actual).toBe(0)
    expect(auto.variacion).toBeCloseTo(-100)
    const solo = compararConMesesAnteriores([g('2026-12-01', 'Nuevo', 2, 100)], '2026-12-01', hoy)
    expect(solo[0].variacion).toBeNull()
    expect(solo[0].promedio).toBe(0)
  })

  it('en un mes terminado compara meses completos', () => {
    const r = compararConMesesAnteriores(gastos, '2026-11-01', hoy).find((f) => f.fondo === 'Casa')!
    expect(r.actual).toBe(60000)
    expect(r.anteriorAMismaAltura).toBe(90000)
  })
})
