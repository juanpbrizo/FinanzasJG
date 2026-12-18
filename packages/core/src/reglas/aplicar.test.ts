import { describe, expect, it } from 'vitest'
import { buscarRegla, categoriaDelMes, normalizar, patronSugerido } from './aplicar'

const reglas = [
  { id: '1', patron: 'Uber', categoria_plantilla_id: 'transporte' },
  { id: '2', patron: 'uber eats', categoria_plantilla_id: 'delivery' },
  { id: '3', patron: 'Farmacía', categoria_plantilla_id: 'salud' },
]

describe('buscarRegla', () => {
  it('ignora mayusculas y acentos', () => {
    expect(buscarRegla('FARMACIA del centro', reglas)?.id).toBe('3')
    expect(buscarRegla('viaje en uber', reglas)?.id).toBe('1')
  })
  it('gana el patron mas largo', () => {
    expect(buscarRegla('Uber  Eats pizza', reglas)?.id).toBe('2')
  })
  it('sin coincidencia devuelve null', () => {
    expect(buscarRegla('super', reglas)).toBeNull()
    expect(buscarRegla('u', reglas)).toBeNull()
  })
})

describe('categoriaDelMes', () => {
  it('busca la categoria del mes por plantilla', () => {
    const fondos = [
      { id: 'f1', categorias_mensuales: [{ id: 'c1', plantilla_id: 'super' }] },
      { id: 'f2', categorias_mensuales: [{ id: 'c2', plantilla_id: 'transporte' }] },
    ]
    expect(categoriaDelMes(fondos, 'transporte')).toEqual({
      fondo_id: 'f2',
      categoria_mensual_id: 'c2',
    })
    expect(categoriaDelMes(fondos, 'otra')).toBeNull()
  })
})

describe('patronSugerido', () => {
  it('toma las dos primeras palabras normalizadas', () => {
    expect(patronSugerido('  Café Martínez centro')).toBe('cafe martinez')
    expect(normalizar('Ñandú')).toBe('nandu')
  })
})
