import { describe, expect, it } from 'vitest'
import { factoresPesosDeHoy, leerInflacion } from './ipc'

const inflacion = leerInflacion([
  { fecha: '2026-09-30', valor: 2 },
  { fecha: '2026-10-31', valor: 3 },
  { fecha: '2026-11-30', valor: 1.5 },
  { fecha: 'basura', valor: 9 },
])

describe('leerInflacion', () => {
  it('indexa por mes e ignora filas raras', () => {
    expect(inflacion).toEqual({ '2026-09': 2, '2026-10': 3, '2026-11': 1.5 })
  })
  it('falla si no hay datos', () => {
    expect(() => leerInflacion([])).toThrow()
    expect(() => leerInflacion({})).toThrow()
  })
})

describe('factoresPesosDeHoy', () => {
  it('acumula la inflación de los meses posteriores', () => {
    const { factores, estimados } = factoresPesosDeHoy(
      ['2026-09-01', '2026-10-01', '2026-11-01'],
      inflacion,
      '2026-11-01',
    )
    expect(factores['2026-11-01']).toBe(1)
    expect(factores['2026-10-01']).toBeCloseTo(1.015)
    expect(factores['2026-09-01']).toBeCloseTo(1.03 * 1.015)
    expect(estimados).toEqual([])
  })
  it('estima los meses sin publicar con el último dato', () => {
    const { factores, estimados } = factoresPesosDeHoy(['2026-11-01'], inflacion, '2026-12-01')
    expect(factores['2026-11-01']).toBeCloseTo(1.015)
    expect(estimados).toEqual(['2026-12'])
  })
  it('pasa de diciembre a enero', () => {
    const { factores, estimados } = factoresPesosDeHoy(
      ['2025-12-01'],
      { '2026-01': 10 },
      '2026-01-01',
    )
    expect(factores['2025-12-01']).toBeCloseTo(1.1)
    expect(estimados).toEqual([])
  })
})
