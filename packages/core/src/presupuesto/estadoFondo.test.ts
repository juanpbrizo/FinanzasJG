import { describe, expect, it } from 'vitest'
import { estadoFondo, fondosEnAlerta, gastoDelFondo } from './estadoFondo'

const fondo = (presupuesto: number, ...montos: (number | string)[]) => ({
  nombre: `F${presupuesto}`,
  monto_presupuestado: presupuesto,
  categorias_mensuales: [{ movimientos: montos.map((monto) => ({ monto })) }],
})

describe('estadoFondo', () => {
  it('suma los movimientos de todas las categorias', () => {
    const f = {
      categorias_mensuales: [
        { movimientos: [{ monto: 10 }, { monto: '5.5' }] },
        { movimientos: [] },
        {},
      ],
    }
    expect(gastoDelFondo(f)).toBe(15.5)
  })

  it('marca ok por debajo del 80 %', () => {
    expect(estadoFondo(fondo(1000, 799)).nivel).toBe('ok')
  })

  it('marca alerta desde el 80 % hasta el 100 % inclusive', () => {
    expect(estadoFondo(fondo(1000, 800)).nivel).toBe('alerta')
    expect(estadoFondo(fondo(1000, 1000)).nivel).toBe('alerta')
  })

  it('marca excedido por encima del 100 %', () => {
    const e = estadoFondo(fondo(1000, 600, 500))
    expect(e.nivel).toBe('excedido')
    expect(e.disponible).toBe(-100)
  })

  it('un fondo sin presupuesto con gastos esta excedido, sin gastos esta ok', () => {
    expect(estadoFondo(fondo(0, 1)).nivel).toBe('excedido')
    expect(estadoFondo(fondo(0)).nivel).toBe('ok')
  })

  it('fondosEnAlerta ordena del mas pasado al menos', () => {
    const lista = fondosEnAlerta([fondo(100, 10), fondo(200, 170), fondo(300, 400)])
    expect(lista.map((e) => e.fondo.nombre)).toEqual(['F300', 'F200'])
  })
})
