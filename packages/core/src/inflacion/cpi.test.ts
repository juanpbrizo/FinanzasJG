import { describe, expect, it } from 'vitest'
import { leerCpiUsa } from './cpi'

describe('leerCpiUsa', () => {
  it('saca la inflación de cada mes y completa los que faltan', () => {
    const r = leerCpiUsa(
      'Date,Index,Inflation\n2025-08-01,100,\n2025-09-01,101,1\r\n2025-11-01,103.0301,\n2025-12-01,,\n',
    )
    expect(Object.keys(r)).toEqual(['2025-09', '2025-10', '2025-11'])
    expect(r['2025-09']).toBeCloseTo(1)
    expect(r['2025-10']).toBeCloseTo(1)
  })
  it('falla si no hay datos', () => {
    expect(() => leerCpiUsa('<html>')).toThrow()
  })
})
