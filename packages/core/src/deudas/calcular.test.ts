import { describe, expect, it } from 'vitest'
import { SIN_ASIGNAR } from '../presupuesto/moverPlata'
import {
  cuentasParaPagar,
  errorDelPago,
  estadoDeuda,
  fondosParaPasarPlata,
  fondosSinDeuda,
  origenDelPago,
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
  fondoPlantillaId: 'fp-1',
  ...cambios,
})
const fondo = (id: string, plantilla_id: string, presupuesto: number, gastado = 0) => ({
  id,
  plantilla_id,
  monto_presupuestado: presupuesto,
  categorias_mensuales: [{ movimientos: [{ monto: gastado }] }],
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

  it('propone pagar con lo separado en su fondo', () => {
    expect(origenDelPago(deuda(), [fondo('f-1', 'fp-1', 100)])).toBe('f-1')
    expect(origenDelPago(deuda(), [fondo('f-1', 'fp-1', 100, 100)])).toBe(SIN_ASIGNAR)
    expect(origenDelPago(deuda({ fondoPlantillaId: null }), [fondo('f-1', 'fp-1', 9)])).toBe(
      SIN_ASIGNAR,
    )
  })

  it('no ofrece pasarle plata al fondo de una deuda, salvo que este pasado', () => {
    const fondos = [fondo('f-1', 'fp-1', 100), fondo('f-2', 'fp-2', 100)]
    expect(fondosParaPasarPlata(fondos, [deuda()]).map((f) => f.id)).toEqual(['f-2'])
    expect(fondosParaPasarPlata([fondo('f-1', 'fp-1', 100, 150)], [deuda()])).toHaveLength(1)
    expect(fondosParaPasarPlata(fondos, undefined)).toHaveLength(2)
  })

  it('encuentra los fondos de deuda sin monto y las cuentas que sirven', () => {
    const plantilla = [
      { id: 'fp-1', tipo: 'deuda' },
      { id: 'fp-2', tipo: 'deuda' },
      { id: 'fp-3', tipo: 'gasto' },
    ]
    expect(fondosSinDeuda(plantilla, [deuda()]).map((f) => f.id)).toEqual(['fp-2'])
    const cuentas = [
      { id: 'a', activa: true, moneda: 'ARS' },
      { id: 'b', activa: true, moneda: 'USD' },
      { id: 'c', activa: false, moneda: 'ARS' },
    ]
    expect(cuentasParaPagar(cuentas, 'ARS').map((c) => c.id)).toEqual(['a'])
    expect(cuentasParaPagar(cuentas, 'USD').map((c) => c.id)).toEqual(['a', 'b'])
  })
})
