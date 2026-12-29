import { describe, expect, it } from 'vitest'
import { filaIngreso } from './api'
import { dolarDelMes, leerHistoriaDolar } from './dolarMensual'
import {
  armarMeses,
  cambiosDeSalario,
  compararConGastos,
  compararConInflacion,
  escala,
  formatCambio,
  fraseResultado,
  resultado,
  ultimosMeses,
  type IngresoDeHistoria,
} from './evolucion'

const pesos = (periodo: string, monto: number, es_fijo = true): IngresoDeHistoria => ({
  periodo,
  monto,
  moneda: 'ARS',
  monto_original: null,
  es_fijo,
})
const armar = (datos: Partial<Parameters<typeof armarMeses>[0]>) =>
  armarMeses({
    ingresos: [],
    anteriores: [],
    gastos: [],
    dolar: undefined,
    actual: '2026-12-01',
    ...datos,
  })

describe('dólar mensual', () => {
  const dolar = leerHistoriaDolar([
    { fecha: '2026-10-01', venta: 1000 },
    { fecha: '2026-10-02', venta: 1100 },
    { fecha: '2026-11-02', venta: 1200 },
    { fecha: 'x', venta: 5 },
    null,
  ])
  it('promedia por mes', () => expect(dolar).toEqual({ '2026-10': 1050, '2026-11': 1200 }))
  it('usa el último dato solo para meses posteriores', () => {
    expect(dolarDelMes(dolar, '2026-12-01')).toBe(1200)
    expect(dolarDelMes(dolar, '2026-09-01')).toBeNull()
  })
  it('falla si no trae nada', () => expect(() => leerHistoriaDolar([])).toThrow())
})

describe('armarMeses', () => {
  it('separa fijos de extras y no convierte lo cobrado en dólares', () => {
    const [mes] = armar({
      ingresos: [
        pesos('2026-11-01', 1_000_000),
        pesos('2026-11-01', 50_000, false),
        {
          periodo: '2026-11-01',
          monto: 130_000,
          moneda: 'USD',
          monto_original: 100,
          es_fijo: false,
        },
      ],
      dolar: { '2026-11': 1000 },
    })
    expect(mes).toMatchObject({
      salario: 1_000_000,
      salarioUsd: 1000,
      extras: 180_000,
      extrasUsd: 150,
      gastado: null,
    })
  })
  it('usa el salario anterior solo si el mes no tiene uno propio', () => {
    const meses = armar({
      ingresos: [pesos('2026-02-01', 200)],
      anteriores: [
        { periodo: '2026-01-01', monto: 100, moneda: 'ARS' },
        { periodo: '2026-02-01', monto: 999, moneda: 'ARS' },
      ],
    })
    expect(meses.map((m) => [m.salario, m.soloHistoria, m.extras])).toEqual([
      [100, true, null],
      [200, false, 0],
    ])
  })
  it('un salario viejo en dólares sin cotización no inventa los pesos', () => {
    const [m] = armar({ anteriores: [{ periodo: '2015-01-01', monto: 500, moneda: 'USD' }] })
    expect([m.salario, m.salarioUsd]).toEqual([null, 500])
  })
  it('deja afuera los meses que no llegaron', () => {
    expect(armar({ ingresos: [pesos('2027-01-01', 1)] })).toEqual([])
  })
})

it('ultimosMeses cuenta meses de calendario', () => {
  const meses = ['2025-12-01', '2026-01-01', '2026-12-01'].map((periodo) => ({ periodo }))
  expect(ultimosMeses(meses, 12, '2026-12-01')).toHaveLength(2)
  expect(ultimosMeses(meses, null, '2026-12-01')).toHaveLength(3)
})

describe('contra la inflación', () => {
  const meses = armar({
    ingresos: [pesos('2026-09-01', 100), pesos('2026-10-01', 100), pesos('2026-11-01', 121)],
  })
  it('compara con lo que haría falta para empatar', () => {
    const c = compararConInflacion(meses, { '2026-10': 10, '2026-11': 10 })!
    expect(c.filas.map((f) => f.paraEmpatar)).toEqual([100, 110, 121])
    expect(c.filas[0].enPesosDeHoy).toBe(121)
    expect(c.filas[1].diferencia).toBeCloseTo(-9.09, 2)
    expect(c.subioSalario).toBeCloseTo(21)
    expect(c.subioInflacion).toBeCloseTo(21)
    expect(c.resultado).toBe('empataste')
    expect(c.estimados).toEqual([])
  })
  it('avisa los meses estimados', () => {
    const c = compararConInflacion(meses, { '2026-10': 5 })!
    expect(c.estimados).toEqual(['2026-11'])
    expect(c.resultado).toBe('ganaste')
    expect(fraseResultado(c, 'la inflación')).toBe('Tu salario compra 9,8 % más')
  })
  it('necesita dos salarios', () => {
    expect(compararConInflacion(meses.slice(0, 1), { '2026-10': 5 })).toBeNull()
  })
})

describe('contra los gastos', () => {
  const periodos = ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01']
  const datos = (saltear?: string) =>
    armar({
      ingresos: periodos.map((p) => pesos(p, 100)),
      gastos: periodos
        .filter((p) => p !== saltear)
        .map((periodo, i) => ({ periodo, gastado: i < 3 ? 50 : 80 })),
    })
  it('promedia 3 meses y deja afuera el mes en curso', () => {
    const c = compararConGastos(datos(), '2026-11-01')!
    expect(c.filas.map((f) => f.gastado)).toEqual([50, 60])
    expect(c.subioGastos).toBeCloseTo(20)
    expect(c.subioSalario).toBe(0)
    expect(c.diferencia).toBeCloseTo(-16.67, 2)
    expect(fraseResultado(c, 'tus gastos')).toBe('Tu salario quedó 16,7 % atrás de tus gastos')
  })
  it('no mezcla meses salteados', () => {
    expect(compararConGastos(datos('2026-09-01'), '2026-12-01')).toBeNull()
  })
})

it('cambios contra el mes anterior', () => {
  const meses = armar({ ingresos: [pesos('2026-09-01', 100), pesos('2026-11-01', 110)] })
  const c = cambiosDeSalario(meses)
  expect(c['2026-09-01']).toBeNull()
  expect(c['2026-11-01']).toBeCloseTo(10)
})

it('escala con marcas redondas que cubren los datos', () => {
  expect(escala([110, 390])).toEqual([100, 200, 300, 400])
  expect(escala([5, 5]).length).toBeGreaterThan(1)
  expect(escala([-9, 21])).toEqual([-10, 0, 10, 20, 30])
})

it('resultado y formato', () => {
  expect([1, 0.9, -0.9, -1].map(resultado)).toEqual([
    'ganaste',
    'empataste',
    'empataste',
    'perdiste',
  ])
  expect([12.34, -3, 0.01].map(formatCambio)).toEqual(['+12,3 %', '-3 %', '0 %'])
})

describe('filaIngreso', () => {
  const base = { descripcion: ' Bono ', monto: 100, fecha: '2026-12-01', es_fijo: false }
  it('pasa dólares a pesos y guarda la cotización', () => {
    expect(
      filaIngreso({ ...base, moneda: 'USD', cotizacion: 1500, tipo_cotizacion: 'mep' }),
    ).toMatchObject({ descripcion: 'Bono', monto: 150000, monto_original: 100, moneda: 'USD' })
  })
  it('en pesos no guarda cotización', () => {
    expect(filaIngreso({ ...base, moneda: 'ARS', cotizacion: 1500 })).toMatchObject({
      monto: 100,
      cotizacion: null,
    })
  })
  it('rechaza dólares sin cotización', () => {
    expect(() => filaIngreso({ ...base, moneda: 'USD' })).toThrow('cotización')
  })
})
