import { describe, expect, it } from 'vitest'
import { calcularRitmo, diasDelMes, gastoPorDia, ritmoDeFondosDeGasto } from './ritmo'

describe('diasDelMes', () => {
  it('cuenta bien febrero y meses de 31', () => {
    expect(diasDelMes('2026-02-01')).toBe(28)
    expect(diasDelMes('2028-02-01')).toBe(29)
    expect(diasDelMes('2026-12-01')).toBe(31)
  })
})

describe('calcularRitmo', () => {
  const dia10 = new Date(2026, 11, 10)

  it('proyecta a fin de mes con el ritmo actual', () => {
    const r = calcularRitmo(31000, 100000, '2026-12-01', dia10)!
    expect(r.dia).toBe(10)
    expect(r.proyectado).toBeCloseTo(96100)
    expect(r.estado).toBe('bien')
    // Quedan 69.000 para 22 dias (del 10 al 31).
    expect(r.porDiaDisponible).toBeCloseTo(69000 / 22)
  })

  it('marca justo y pasado', () => {
    expect(calcularRitmo(35000, 100000, '2026-12-01', dia10)!.estado).toBe('justo')
    expect(calcularRitmo(50000, 100000, '2026-12-01', dia10)!.estado).toBe('pasado')
  })

  it('en un mes pasado la proyeccion es lo gastado', () => {
    const r = calcularRitmo(80000, 100000, '2026-11-01', dia10)!
    expect(r.dia).toBe(30)
    expect(r.proyectado).toBeCloseTo(80000)
  })

  it('no proyecta meses futuros y no da negativo si ya se paso', () => {
    expect(calcularRitmo(0, 100000, '2027-01-01', dia10)).toBeNull()
    expect(calcularRitmo(120000, 100000, '2026-12-01', dia10)!.porDiaDisponible).toBe(0)
  })
})

describe('ritmoDeFondosDeGasto', () => {
  it('ignora los fondos de ahorro e inversion', () => {
    const fondos = [
      {
        tipo: 'gasto',
        monto_presupuestado: 100000,
        categorias_mensuales: [{ movimientos: [{ monto: 31000 }] }],
      },
      {
        tipo: 'ahorro',
        monto_presupuestado: 50000,
        categorias_mensuales: [{ movimientos: [{ monto: 50000 }] }],
      },
    ]
    const r = ritmoDeFondosDeGasto(fondos, '2026-12-01', new Date(2026, 11, 10))!
    expect(r.proyectado).toBeCloseTo(96100)
  })
  it('un servicio fijo suma pero no se proyecta', () => {
    const fondos = [
      {
        monto_presupuestado: 500000,
        categorias_mensuales: [
          { movimientos: [{ monto: 400000, servicio_id: 's-1' }, { monto: 31000 }] },
        ],
      },
    ]
    const r = ritmoDeFondosDeGasto(fondos, '2026-12-01', new Date(2026, 11, 10))!
    expect(r.proyectado).toBeCloseTo(496100)
    expect(r.porDiaDisponible).toBeCloseTo(69000 / 22)
    expect(r.estado).toBe('bien')
  })
  it('sin presupuesto de gasto no hay ritmo', () => {
    expect(ritmoDeFondosDeGasto([], '2026-12-01')).toBeNull()
  })
})

describe('gastoPorDia', () => {
  it('reparte la plata libre en los días que quedan, contando hoy', () => {
    expect(gastoPorDia(1100, '2026-12-01', new Date(2026, 11, 21))).toEqual({
      porDia: 100,
      diasRestantes: 11,
    })
  })
  it('no da negativo ni aplica a otros meses', () => {
    expect(gastoPorDia(-50, '2026-12-01', new Date(2026, 11, 31))?.porDia).toBe(0)
    expect(gastoPorDia(100, '2026-11-01', new Date(2026, 11, 21))).toBeNull()
  })
})
