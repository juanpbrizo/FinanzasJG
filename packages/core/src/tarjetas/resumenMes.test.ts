import { describe, expect, it } from 'vitest'
import {
  armarResumenes,
  claveResumen,
  fechaVencimiento,
  periodoDePago,
  resumenPendiente,
  type CargoCredito,
} from './resumenMes'

const visa = { id: 't1', nombre: 'Visa', dia_cierre: 25, dia_vencimiento: 5, mes_impacto_offset: 1 }
const cargo = (c: Partial<CargoCredito>): CargoCredito => ({
  id: Math.random().toString(),
  tarjetaId: 't1',
  descripcion: 'x',
  monto: 100,
  fecha: '2026-12-10',
  periodo: '2026-12-01',
  tipo: 'consumo',
  ...c,
})

describe('fechaVencimiento', () => {
  it('ajusta al ultimo dia en meses cortos', () => {
    expect(fechaVencimiento('2027-01-01', 5)).toBe('2027-01-05')
    expect(fechaVencimiento('2027-02-01', 31)).toBe('2027-02-28')
  })
})

describe('periodoDePago', () => {
  it('un consumo antes del cierre se paga el mes siguiente', () => {
    expect(periodoDePago(cargo({ fecha: '2026-12-10' }), visa)).toBe('2027-01-01')
  })
  it('un consumo despues del cierre se paga dos meses despues', () => {
    expect(periodoDePago(cargo({ fecha: '2026-12-27' }), visa)).toBe('2027-02-01')
  })
  it('cuotas y suscripciones ya estan en su mes de pago', () => {
    expect(periodoDePago(cargo({ tipo: 'cuota', periodo: '2027-01-01' }), visa)).toBe('2027-01-01')
  })
})

describe('armarResumenes', () => {
  it('suma cuotas, suscripciones y consumos del proximo resumen sin vencer', () => {
    const cargos = [
      cargo({ monto: 1000, fecha: '2026-12-10' }),
      cargo({ monto: 500, tipo: 'cuota', periodo: '2027-01-01' }),
      cargo({ monto: 200, tipo: 'suscripcion', periodo: '2027-01-01' }),
      cargo({ monto: 300, tipo: 'cuota', periodo: '2026-12-01' }),
      cargo({ monto: 999, tarjetaId: 'otra' }),
      cargo({ monto: 50, fecha: '2026-12-28' }),
    ]
    const [r] = armarResumenes([visa], cargos, '2026-12-18')
    // El de diciembre vencio el 5/12: no cuenta.
    expect(r.proximo?.periodoPago).toBe('2027-01-01')
    expect(r.proximo?.vencimiento).toBe('2027-01-05')
    expect(r.proximo?.total).toBe(1700)
    expect(r.siguiente?.periodoPago).toBe('2027-02-01')
    expect(r.siguiente?.total).toBe(50)
  })
  it('sin cargos no hay resumen', () => {
    expect(armarResumenes([visa], [], '2026-12-18')[0].proximo).toBeNull()
  })
  it('marca el resumen pagado y el pendiente pasa al siguiente', () => {
    const cargos = [
      cargo({ monto: 1000, fecha: '2026-12-10' }),
      cargo({ monto: 50, fecha: '2026-12-28' }),
    ]
    const pagados = new Set([claveResumen(visa.id, '2027-01-01')])
    const [r] = armarResumenes([visa], cargos, '2026-12-18', pagados)
    expect(r.proximo?.pagado).toBe(true)
    expect(r.siguiente?.pagado).toBe(false)
    expect(resumenPendiente(r)?.periodoPago).toBe('2027-02-01')
  })
})
