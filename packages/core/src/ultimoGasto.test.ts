import { describe, expect, it } from 'vitest'
import { resolverUltimoGasto } from './ultimoGasto'

const fondos = [
  {
    id: 'f1',
    nombre: 'Casa',
    categorias_mensuales: [
      { id: 'c1', nombre: 'Super' },
      { id: 'c2', nombre: 'Luz' },
    ],
  },
]

describe('resolverUltimoGasto', () => {
  it('encuentra fondo y categoria por nombre', () => {
    const r = resolverUltimoGasto(fondos, {
      fondoNombre: 'Casa',
      categoriaNombre: 'Luz',
      medioPago: 'debito',
      cuentaId: 'cta-1',
    })
    expect(r).toEqual({
      fondo_id: 'f1',
      categoria_mensual_id: 'c2',
      medio_pago: 'debito',
      cuenta_id: 'cta-1',
    })
  })

  it('si la categoria ya no existe deja el fondo y la categoria vacia', () => {
    const r = resolverUltimoGasto(fondos, { fondoNombre: 'Casa', categoriaNombre: 'Gas' })
    expect(r).toEqual({
      fondo_id: 'f1',
      categoria_mensual_id: '',
      medio_pago: 'efectivo',
      cuenta_id: '',
    })
  })

  it('sin datos previos devuelve todo vacio', () => {
    expect(resolverUltimoGasto(fondos, null)).toEqual({
      fondo_id: '',
      categoria_mensual_id: '',
      medio_pago: 'efectivo',
      cuenta_id: '',
    })
  })
})
