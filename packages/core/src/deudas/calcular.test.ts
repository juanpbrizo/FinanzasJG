import { describe, expect, it } from 'vitest'
import { SIN_ASIGNAR } from '../presupuesto/moverPlata'
import {
  armarConversion,
  cuentasParaPagar,
  errorDelPago,
  estadoDeuda,
  fondosParaPasarPlata,
  pagaDeMas,
  totalDeudas,
  type Deuda,
} from './calcular'

const deuda = (cambios: Partial<Deuda> = {}): Deuda => ({
  id: 'd-1',
  nombre: 'Préstamo',
  moneda: 'ARS',
  saldo: 750,
  pagado: 250,
  ...cambios,
})
const origen = { id: SIN_ASIGNAR, nombre: 'Sin asignar', disponible: 500 }

describe('deudas', () => {
  it('muestra cuanto se pago', () => {
    expect(estadoDeuda(deuda())).toMatchObject({ porcentaje: 25, saldada: false })
    expect(estadoDeuda(deuda({ saldo: 0 }))).toMatchObject({ porcentaje: 100, saldada: true })
    expect(estadoDeuda(deuda({ pagado: 0 }))).toMatchObject({ porcentaje: 0, saldada: false })
  })

  it('suma pesos y dolares por separado', () => {
    expect(
      totalDeudas([deuda(), deuda({ saldo: 0.1 }), deuda({ moneda: 'USD', saldo: 9 })]),
    ).toEqual({ ARS: 750.1, USD: 9 })
  })

  it('revisa el pago antes de mandarlo', () => {
    const pago = { monto: 500, cotizacion: NaN, origen }
    expect(errorDelPago(deuda(), pago)).toBeNull()
    expect(errorDelPago(undefined, pago)).toMatch(/Elegí una deuda/)
    expect(errorDelPago(deuda(), { ...pago, monto: NaN })).toMatch(/mayor a 0/)
    expect(errorDelPago(deuda(), { ...pago, monto: 501 })).toMatch(/No alcanza/)
    expect(errorDelPago(deuda(), { ...pago, origen: undefined })).toMatch(/de dónde/)
    const enDolares = deuda({ moneda: 'USD' })
    expect(errorDelPago(enDolares, { ...pago, monto: 1 })).toMatch(/cotización/)
    expect(errorDelPago(enDolares, { ...pago, monto: 1, cotizacion: 1500 })).toMatch(/No alcanza/)
    expect(pagaDeMas(deuda(), 750)).toBe(false)
    expect(pagaDeMas(deuda(), 750.01)).toBe(true)
  })

  it('no ofrece pasarle plata a un fondo de deuda ni a uno convertido', () => {
    const fondos = [
      { id: 'f-1', tipo: 'deuda' },
      { id: 'f-2', tipo: 'gasto' },
      { id: 'f-3', tipo: 'gasto', convertido: true },
    ]
    expect(fondosParaPasarPlata(fondos).map((f) => f.id)).toEqual(['f-2'])
  })

  it('arma una deuda por fondo o una sola con todos', () => {
    const fondos = [{ plantilla_id: 'a' }, { plantilla_id: 'b' }]
    const una = { nombre: 'Banco', moneda: 'ARS' as const, monto: 10 }
    const otra = { nombre: 'Primo', moneda: 'USD' as const, monto: 5 }
    expect(armarConversion(fondos, { a: una, b: otra }, null)).toEqual([
      { ...una, fondos: ['a'] },
      { ...otra, fondos: ['b'] },
    ])
    expect(armarConversion(fondos, { a: una, b: otra }, { ...una, monto: 99 })).toEqual([
      { ...una, monto: 99, fondos: ['a', 'b'] },
    ])
  })

  it('encuentra las cuentas que sirven', () => {
    const cuentas = [
      { id: 'a', activa: true, moneda: 'ARS' },
      { id: 'b', activa: true, moneda: 'USD' },
      { id: 'c', activa: false, moneda: 'ARS' },
    ]
    expect(cuentasParaPagar(cuentas, 'ARS').map((c) => c.id)).toEqual(['a'])
    expect(cuentasParaPagar(cuentas, 'USD').map((c) => c.id)).toEqual(['a', 'b'])
  })
})
