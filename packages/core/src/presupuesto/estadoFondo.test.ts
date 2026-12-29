import { describe, expect, it } from 'vitest'
import {
  cruceDeUmbral,
  estadoFondo,
  fondosEnAlerta,
  fondosVigentes,
  gastoDelFondo,
} from './estadoFondo'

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

describe('cruceDeUmbral', () => {
  const fondo = (gastado: number, presupuesto = 1000) => ({
    monto_presupuestado: presupuesto,
    categorias_mensuales: [{ movimientos: [{ monto: gastado }] }],
  })

  it('avisa al pasar al 80 %', () => {
    expect(cruceDeUmbral(fondo(700), 150)).toMatchObject({ nivel: 'alerta', porcentaje: 85 })
  })
  it('avisa al pasarse del presupuesto aunque ya estuviera en alerta', () => {
    expect(cruceDeUmbral(fondo(850), 200)).toMatchObject({ nivel: 'excedido', disponible: -50 })
  })
  it('no repite el aviso si el nivel no cambia', () => {
    expect(cruceDeUmbral(fondo(100), 50)).toBeNull()
    expect(cruceDeUmbral(fondo(850), 50)).toBeNull()
    expect(cruceDeUmbral(fondo(1100), 50)).toBeNull()
  })
})

describe('línea automática de servicios', () => {
  const servicios = { ...fondo(1000, 1000), id: 'f-serv', de_servicios: true }

  it('está siempre al 100 % y no avisa ni recibe gastos', () => {
    expect(estadoFondo(servicios).nivel).toBe('ok')
    expect(fondosEnAlerta([servicios])).toEqual([])
    expect(cruceDeUmbral(servicios, 500)).toBeNull()
    expect(fondosVigentes([servicios])).toEqual([])
    expect(fondosVigentes([servicios], 'f-serv')).toHaveLength(1)
  })
})
