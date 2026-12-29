import { describe, expect, it } from 'vitest'
import {
  errorDelPase,
  estadoFrasco,
  excesoDelTope,
  faltaParaElTope,
  pesosDelPase,
  totalEnFrascos,
  type Frasco,
} from './calcular'

const frasco = (cambios: Partial<Frasco> = {}): Frasco => ({
  id: 'fr-1',
  nombre: 'Mudanza',
  moneda: 'ARS',
  tope: 1000,
  fecha: null,
  saldo: 400,
  aporteAutomatico: null,
  movimientos: 1,
  ...cambios,
})
const sinAsignar = { id: 'sin-asignar', nombre: 'Sin asignar', disponible: 500 }
const HOY = '2026-12-29'

describe('frascos', () => {
  it('calcula lo que falta para el tope', () => {
    expect(faltaParaElTope(frasco())).toBe(600)
    expect(faltaParaElTope(frasco({ saldo: 1200 }))).toBe(0)
    expect(faltaParaElTope(frasco({ tope: null }))).toBeNull()
  })

  it('dice cuanto falta, el ritmo o el aporte para llegar a tiempo', () => {
    expect(estadoFrasco(frasco(), HOY)).toMatchObject({ porcentaje: 40, lleno: false })
    expect(estadoFrasco(frasco({ aporteAutomatico: 300 }), HOY).detalle).toMatch(/2 meses/)
    expect(estadoFrasco(frasco({ fecha: '2027-03-01' }), HOY).detalle).toMatch(/200,00 por mes/)
    expect(estadoFrasco(frasco({ fecha: '2026-10-01' }), HOY).detalle).toMatch(/Se pasó la fecha/)
    expect(estadoFrasco(frasco({ saldo: 1000 }), HOY)).toMatchObject({ lleno: true })
    expect(estadoFrasco(frasco({ tope: null }), HOY).porcentaje).toBeNull()
  })

  it('suma pesos y dolares por separado', () => {
    expect(
      totalEnFrascos([frasco(), frasco({ saldo: 0.1 }), frasco({ moneda: 'USD', saldo: 50 })]),
    ).toEqual({ ARS: 400.1, USD: 50 })
  })

  it('pasa a pesos solo los frascos en dolares', () => {
    expect(pesosDelPase('ARS', 100, NaN)).toBe(100)
    expect(pesosDelPase('USD', 10, 1500)).toBe(15000)
    expect(pesosDelPase('USD', 10, NaN)).toBeNull()
  })

  it('no deja guardar mas de lo que hay ni sacar mas que el saldo', () => {
    const guardar = { sentido: 'guardar', cotizacion: NaN, origen: sinAsignar } as const
    expect(errorDelPase(frasco(), { ...guardar, monto: 500 })).toBeNull()
    expect(errorDelPase(frasco(), { ...guardar, monto: 501 })).toMatch(/No alcanza/)
    expect(errorDelPase(frasco(), { ...guardar, monto: 0 })).toMatch(/mayor a 0/)
    expect(errorDelPase(undefined, { ...guardar, monto: 1 })).toMatch(/Elegí un frasco/)
    expect(errorDelPase(frasco({ moneda: 'USD' }), { ...guardar, monto: 1 })).toMatch(/cotización/)
    expect(
      errorDelPase(frasco({ moneda: 'USD' }), { ...guardar, monto: 1, cotizacion: 1500 }),
    ).toMatch(/No alcanza/)
    const sacar = { sentido: 'sacar', cotizacion: NaN, origen: undefined } as const
    expect(errorDelPase(frasco(), { ...sacar, monto: 400 })).toBeNull()
    expect(errorDelPase(frasco(), { ...sacar, monto: 401 })).toMatch(/hay/)
  })

  it('al pasarse del tope ofrece lo que falta o el tope nuevo', () => {
    expect(excesoDelTope(frasco(), 600)).toBeNull()
    expect(excesoDelTope(frasco(), 700)).toEqual({ falta: 600, topeNuevo: 1100 })
    expect(excesoDelTope(frasco({ tope: null }), 9999)).toBeNull()
  })
})
