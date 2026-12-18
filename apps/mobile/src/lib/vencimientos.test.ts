import { describe, expect, it } from 'vitest'
import type { ResumenTarjetaMes } from '@finanzasjg/core/tarjetas/resumenMes'
import { avisosDeVencimiento } from './vencimientos'

const visa = { id: 't1', nombre: 'Visa', dia_cierre: 25, dia_vencimiento: 5 }
const resumen = (o: Partial<ResumenTarjetaMes> = {}): ResumenTarjetaMes => ({
  tarjeta: visa,
  periodoPago: '2027-01-01',
  vencimiento: '2027-01-05',
  total: 1000,
  cargos: [],
  pagado: false,
  ...o,
})

describe('avisosDeVencimiento', () => {
  it('avisa dos dias antes a las 10', () => {
    const [a] = avisosDeVencimiento(
      [{ proximo: resumen(), siguiente: null }],
      new Date(2026, 11, 18),
    )
    expect(a.fecha).toEqual(new Date(2027, 0, 3, 10))
    expect(a.id).toBe('vencimiento-t1-2027-01-01')
    expect(a.titulo).toContain('Visa')
  })
  it('no avisa resumenes pagados, vacios ni avisos ya pasados', () => {
    const avisos = avisosDeVencimiento(
      [
        {
          proximo: resumen({ pagado: true }),
          siguiente: resumen({ periodoPago: '2027-02-01', vencimiento: '2027-02-05', total: 0 }),
        },
        { proximo: resumen({ vencimiento: '2026-12-19' }), siguiente: null },
      ],
      new Date(2026, 11, 18, 12),
    )
    expect(avisos).toEqual([])
  })
})
