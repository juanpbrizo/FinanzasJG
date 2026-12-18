import { describe, expect, it } from 'vitest'
import { escaparLike, hayFiltros, normalizarFiltros } from './filtros'

describe('filtros de movimientos', () => {
  it('descarta vacios y recorta el texto', () => {
    expect(normalizarFiltros({ texto: '  super ', fondo: '', montoMin: '' })).toEqual({
      texto: 'super',
    })
  })

  it('convierte montos y descarta los invalidos', () => {
    expect(normalizarFiltros({ montoMin: '100', montoMax: 'abc' })).toEqual({ montoMin: 100 })
    expect(normalizarFiltros({ montoMin: '0' })).toEqual({ montoMin: 0 })
  })

  it('escapa comodines de LIKE', () => {
    expect(escaparLike('50%_off\\')).toBe('50\\%\\_off\\\\')
  })

  it('hayFiltros', () => {
    expect(hayFiltros({})).toBe(false)
    expect(hayFiltros({ medioPago: 'debito' })).toBe(true)
  })
})
