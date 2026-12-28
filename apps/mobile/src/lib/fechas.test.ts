import { describe, expect, it } from 'vitest'
import {
  agruparPorDia,
  fechaCercana,
  fechaCorta,
  semanasDelMes,
  sumarDias,
  tituloDia,
} from './fechas'

const HOY = '2026-12-28'

describe('fechas para mostrar', () => {
  it('nombra hoy y ayer, y acorta el resto', () => {
    expect(fechaCercana('2026-12-28', HOY)).toBe('Hoy')
    expect(fechaCercana('2026-12-27', HOY)).toBe('Ayer')
    expect(fechaCercana('2026-12-03', HOY)).toBe('3 dic')
    expect(fechaCorta('2025-12-03', HOY)).toBe('3 dic 2025')
    // El vencimiento de enero, visto en diciembre, no necesita el año.
    expect(fechaCorta('2027-01-05', HOY)).toBe('5 ene')
  })

  it('titula los días', () => {
    expect(tituloDia('2026-12-17', HOY)).toBe('Jueves 17 de diciembre')
    expect(tituloDia('2025-12-17', HOY)).toBe('Miércoles 17 de diciembre de 2025')
  })

  it('suma días cruzando el año', () => {
    expect(sumarDias('2027-01-01', -1)).toBe('2026-12-31')
  })
})

describe('semanasDelMes', () => {
  it('arranca en lunes y completa las semanas', () => {
    const semanas = semanasDelMes('2026-12-01')
    expect(semanas[0]).toEqual([
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
    expect(semanas.every((s) => s.length === 7)).toBe(true)
    expect(semanas.flat().filter(Boolean)).toHaveLength(31)
  })
})

describe('agruparPorDia', () => {
  it('ordena los días y suma cada uno', () => {
    const grupos = agruparPorDia([
      { id: 1, fecha: '2026-12-03', monto: 10 },
      { id: 2, fecha: '2026-12-28', monto: 5 },
      { id: 3, fecha: '2026-12-03', monto: 7 },
    ])
    expect(grupos.map((g) => [g.fecha, g.total])).toEqual([
      ['2026-12-28', 5],
      ['2026-12-03', 17],
    ])
  })
})
