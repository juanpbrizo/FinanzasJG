import { describe, expect, it } from 'vitest'
import { gastoPorTag, gastosDelMes, tagsDelMes, tagsDePlantilla } from './tags'

const gasto = (monto: number | string, dia = '05') => ({
  id: `m-${monto}`,
  monto,
  fecha_transaccion: `2026-12-${dia}`,
})
const FONDOS = [
  {
    id: 'casa',
    nombre: 'Casa',
    tipo: 'gasto',
    categorias_mensuales: [
      { id: 'c1', nombre: 'Súper', plantilla_id: 'p1', movimientos: [gasto('100.50'), gasto(50)] },
      { id: 'c2', nombre: 'Luz', plantilla_id: 'p2', movimientos: [] },
      { id: 'c3', nombre: 'Borrada', plantilla_id: null, movimientos: [] },
    ],
  },
  {
    id: 'viaje',
    nombre: 'Viaje',
    tipo: 'gasto',
    categorias_mensuales: [
      { id: 'c4', nombre: 'super', plantilla_id: 'p4', movimientos: [gasto(49.5, '09')] },
    ],
  },
  {
    id: 'ahorro',
    nombre: 'Ahorro',
    tipo: 'ahorro',
    categorias_mensuales: [
      { id: 'c5', nombre: 'Retiro', plantilla_id: 'p5', movimientos: [gasto(200, '01')] },
    ],
  },
]

describe('tagsDelMes', () => {
  it('aclara el fondo si se repite el nombre y saca ahorro y borrados sin gastos', () => {
    expect(tagsDelMes(FONDOS).map((t) => t.etiqueta)).toEqual([
      'Luz',
      'Súper (Casa)',
      'super (Viaje)',
    ])
  })
  it('conserva el tag del gasto que se edita', () => {
    expect(tagsDelMes(FONDOS, 'c5').map((t) => t.id)).toContain('c5')
    expect(tagsDelMes(FONDOS, 'c3').map((t) => t.id)).toContain('c3')
  })
})

it('tagsDePlantilla junta las categorías de los fondos de gasto', () => {
  const tags = tagsDePlantilla([
    { id: 'f', nombre: 'Casa', tipo: 'gasto', categorias_plantilla: [{ id: 'a', nombre: 'Luz' }] },
    { id: 'g', nombre: 'A', tipo: 'inversion', categorias_plantilla: [{ id: 'b', nombre: 'X' }] },
  ])
  expect(tags).toEqual([{ id: 'a', nombre: 'Luz', etiqueta: 'Luz', fondoId: 'f' }])
})

describe('gastoPorTag', () => {
  it('junta el mismo nombre de dos fondos y suma 100 %', () => {
    const tags = gastoPorTag(FONDOS)
    expect(tags.map((t) => [t.clave, t.total, t.cantidad])).toEqual([
      ['super', 200, 3],
      ['retiro', 200, 1],
    ])
    expect(tags.reduce((s, t) => s + t.porcentaje, 0)).toBeCloseTo(100)
  })
  it('sin gastos no hay nada que graficar', () => {
    expect(gastoPorTag(undefined)).toEqual([])
  })
})

it('gastosDelMes ordena por fecha y filtra por tag', () => {
  expect(gastosDelMes(FONDOS).map((g) => g.monto)).toEqual([49.5, '100.50', 50, 200])
  expect(gastosDelMes(FONDOS, 'retiro')).toMatchObject([
    { fondo_id: 'ahorro', categoria_mensual_id: 'c5', categoria_nombre: 'Retiro' },
  ])
})
