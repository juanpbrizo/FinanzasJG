import { describe, expect, it } from 'vitest'
import {
  anualDesdeTna,
  errorDeSimulacion,
  formatCompacto,
  inflacionUltimoAnio,
  proyectar,
  puestoYGanado,
  rendimientoReal,
  tnaDesdeAnual,
  totalInvertido,
  type Flujo,
  type Valuacion,
} from './calcular'

const creado = '2026-01-01T10:00:00Z'
const ajuste = (fecha: string, capital: number, hora = '2030-01-01T10:00:00Z'): Valuacion => ({
  fecha,
  capital,
  creado: hora,
})
const flujo = (fecha: string, monto: number): Flujo => ({ fecha, monto, creado })
const base = { capitalInicial: 2000, fechaInicio: '2026-01-01', capitalizacion: 6 } as const

describe('proyectar', () => {
  it('suma el interes cada 6 meses', () => {
    const p = proyectar({ capital: 1000, aporteMensual: 0, tna: 10, capitalizacion: 6 }, 2)
    expect(p.map((x) => x.anio)).toEqual([0, 1, 2])
    expect(p[1].total).toBeCloseTo(1000 * 1.05 ** 2)
    expect(p[2].total).toBeCloseTo(1000 * 1.05 ** 4)
    expect(p[2].puesto).toBe(1000)
  })
  it('cuanto mas seguido se suma, mas rinde', () => {
    const total = (capitalizacion: 1 | 12) =>
      proyectar({ capital: 1000, aporteMensual: 0, tna: 12, capitalizacion }, 1)[1].total
    expect(total(12)).toBeCloseTo(1120)
    expect(total(1)).toBeCloseTo(1000 * 1.01 ** 12)
  })
  it('cuenta los aportes desde el mes en que entran', () => {
    const p = proyectar({ capital: 0, aporteMensual: 100, tna: 12, capitalizacion: 1 }, 1)
    expect(p[1].puesto).toBe(1200)
    expect(p[1].total).toBeCloseTo((100 * (1.01 ** 12 - 1)) / 0.01)
  })
  it('descuenta la inflacion', () => {
    const p = proyectar({ capital: 1000, aporteMensual: 0, tna: 10, capitalizacion: 12 }, 3, 10)
    expect(p[3].total).toBeCloseTo(1000)
    const conAporte = proyectar(
      { capital: 0, aporteMensual: 100, tna: 0, capitalizacion: 6 },
      1,
      50,
    )
    expect(conAporte[1].puesto).toBeLessThan(1200)
    expect(conAporte[1].total).toBeCloseTo(800)
  })
  it('aguanta 50 años con tasas altas', () => {
    const p = proyectar({ capital: 1e6, aporteMensual: 1e5, tna: 1000, capitalizacion: 1 }, 50)
    expect(Number.isFinite(p[50].total)).toBe(true)
  })
})

describe('rendimientoReal', () => {
  it('2000 que pasan a 2200 en un año son 10 % y una TNA de 9,76 %', () => {
    const r = rendimientoReal(base, [ajuste('2027-01-01', 2200)], [])!
    expect(r.ultimo.ganancia).toBe(200)
    expect(r.ultimo.anual).toBeCloseTo(10, 6)
    expect(r.ultimo.tna).toBeCloseTo(9.7618, 3)
    // Esa TNA, proyectada, vuelve a dar lo mismo.
    const p = proyectar(
      { capital: 2000, aporteMensual: 0, tna: r.ultimo.tna!, capitalizacion: 6 },
      1,
    )
    expect(p[1].total).toBeCloseTo(2200)
  })
  it('no confunde un aporte con ganancia y lo cuenta por el tiempo que estuvo', () => {
    const r = rendimientoReal(base, [ajuste('2027-01-01', 3250)], [flujo('2026-07-01', 1000)])!
    expect(r.ultimo.puesto).toBe(3000)
    expect(r.ultimo.ganancia).toBe(250)
    expect(r.ultimo.anual).toBeGreaterThan(9.9)
    expect(r.ultimo.anual).toBeLessThan(10.2)
  })
  it('cuenta los retiros', () => {
    const r = rendimientoReal(base, [ajuste('2027-01-01', 1100)], [flujo('2027-01-01', -1100)])!
    expect(r.ultimo.anual).toBeCloseTo(10, 6)
  })
  it('da una tasa negativa si se perdio plata', () => {
    expect(rendimientoReal(base, [ajuste('2027-01-01', 1500)], [])!.ultimo.anual).toBeCloseTo(
      -25,
      6,
    )
    expect(rendimientoReal(base, [ajuste('2027-01-01', 0)], [])!.ultimo.anual).toBeCloseTo(-100, 4)
  })
  it('con menos de un mes muestra solo la ganancia', () => {
    const r = rendimientoReal(base, [ajuste('2026-01-20', 2010)], [])!
    expect(r.ultimo).toMatchObject({ ganancia: 10, anual: null, tna: null })
  })
  it('sin capital inicial mide desde el primer aporte', () => {
    const r = rendimientoReal(
      { ...base, capitalInicial: 0, fechaInicio: '2025-01-01' },
      [ajuste('2027-03-01', 1100)],
      [flujo('2026-03-01', 1000)],
    )!
    expect(r.ultimo.desde).toBe('2026-03-01')
    expect(r.ultimo.anual).toBeCloseTo(10, 6)
  })
  it('separa el ultimo año del total', () => {
    const r = rendimientoReal(base, [ajuste('2028-01-01', 2310), ajuste('2027-01-01', 2200)], [])!
    expect(r.ultimo.anual).toBeCloseTo(5, 6)
    expect(r.total.ganancia).toBe(310)
    expect(r.tramos.map((t) => t.ganancia)).toEqual([200, 110])
  })
  it('un aporte del dia del ajuste cargado despues no cuenta en ese tramo', () => {
    const r = rendimientoReal(
      base,
      [ajuste('2027-01-01', 2200, '2027-01-01T10:00:00.5+00:00')],
      [{ fecha: '2027-01-01', monto: 500, creado: '2027-01-01T12:00:00Z' }],
    )!
    expect(r.ultimo.ganancia).toBe(200)
  })
  it('descuenta la inflacion publicada', () => {
    const inflacion = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [
        i === 11 ? '2027-01' : `2026-${String(i + 2).padStart(2, '0')}`,
        i ? 0 : 10,
      ]),
    )
    const r = rendimientoReal(base, [ajuste('2027-01-01', 2200)], [], inflacion)!
    expect(r.ultimo.ganancia).toBeCloseTo(0)
    expect(r.ultimo.anual).toBeCloseTo(0, 6)
  })
  it('sin ajustes no hay TNA real', () => {
    expect(rendimientoReal(base, [], [])).toBeNull()
  })
})

describe('otras cuentas', () => {
  it('pasa de TNA a tasa anual y vuelve', () => {
    expect(anualDesdeTna(10, 6)).toBeCloseTo(10.25)
    expect(tnaDesdeAnual(10.25, 6)).toBeCloseTo(10)
  })
  it('separa lo puesto de lo ganado', () => {
    expect(
      puestoYGanado({ capitalInicial: 1000, capital: 1700 }, [flujo('2026-02-01', 500)]),
    ).toEqual({ puesto: 1500, ganado: 200 })
  })
  it('suma por moneda', () => {
    expect(
      totalInvertido([
        { moneda: 'ARS', capital: 0.1 },
        { moneda: 'ARS', capital: 0.2 },
        { moneda: 'USD', capital: 5 },
      ]),
    ).toEqual({ ARS: 0.3, USD: 5 })
  })
  it('acumula los ultimos 12 meses de inflacion', () => {
    const datos = Object.fromEntries(
      Array.from({ length: 13 }, (_, i) => [
        `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
        i ? 1 : 90,
      ]),
    )
    expect(inflacionUltimoAnio(datos)).toMatchObject({ ultimoMes: '2026-01' })
    expect(inflacionUltimoAnio(datos)!.anual).toBeCloseTo((1.01 ** 12 - 1) * 100)
    expect(inflacionUltimoAnio({})).toBeNull()
  })
  it('achica los montos grandes', () => {
    expect(formatCompacto('ARS', 12_345_678)).toBe('$ 12,3 M')
    expect(formatCompacto('USD', 950)).toBe('USD 950')
    expect(formatCompacto('ARS', 2.5e12)).toBe('$ 2,5 billones')
    expect(formatCompacto('ARS', 1e30)).toMatch(/más de/)
  })
  it('revisa lo que se simula', () => {
    const o = { capital: 0, aporteMensual: 0, tna: 10, capitalizacion: 6 } as const
    expect(errorDeSimulacion(o)).toMatch(/capital inicial/)
    expect(errorDeSimulacion({ ...o, capital: 1 })).toBeNull()
    expect(errorDeSimulacion({ ...o, capital: 1, tna: NaN })).toMatch(/TNA/)
  })
})
