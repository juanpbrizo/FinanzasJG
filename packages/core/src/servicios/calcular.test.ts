import { describe, expect, it } from 'vitest'
import {
  historialMontos,
  mesesParaElegir,
  montoVigente,
  proximoCambio,
  suscripcionPorMes,
  totalServicios,
  type Servicio,
} from './calcular'

const alquiler: Servicio = {
  id: 's-1',
  nombre: 'Alquiler',
  dia: 1,
  medioPago: 'transferencia',
  cuentaId: null,
  categoriaId: null,
  activo: true,
  montos: [
    { desde: '2026-10-01', monto: 400000, moneda: 'ARS' },
    { desde: '2027-01-01', monto: 500000, moneda: 'ARS' },
    { desde: '2027-04-01', monto: 300, moneda: 'USD' },
  ],
}

describe('servicios fijos', () => {
  it('cada mes usa el monto que valía entonces', () => {
    expect(montoVigente(alquiler, '2026-09-01')).toBeNull()
    expect(montoVigente(alquiler, '2026-12-01')?.monto).toBe(400000)
    expect(montoVigente(alquiler, '2027-01-01')?.monto).toBe(500000)
    expect(proximoCambio(alquiler, '2027-01-01')?.desde).toBe('2027-04-01')
    expect(proximoCambio(alquiler, '2027-04-01')).toBeNull()
  })

  it('el historial dice cuánto subió, salvo que cambie la moneda', () => {
    const h = historialMontos(alquiler)
    expect(h.map((m) => m.desde)).toEqual(['2027-04-01', '2027-01-01', '2026-10-01'])
    expect(h[0].variacion).toBeNull()
    expect(h[1].variacion).toBeCloseTo(25)
    expect(h[2].variacion).toBeNull()
  })

  it('ofrece este mes y los que siguen, también al cambiar de año', () => {
    expect(mesesParaElegir('2026-12-01', 3)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01'])
  })

  it('suma los activos y pasa los dólares a pesos', () => {
    const luz = { ...alquiler, id: 's-2', activo: false }
    expect(totalServicios([alquiler, luz], '2027-01-01', null)).toBe(500000)
    expect(totalServicios([alquiler], '2027-04-01', 1500)).toBe(450000)
    expect(totalServicios([alquiler], '2027-04-01', null)).toBe(0)
  })

  it('una suscripción anual pesa la doceava parte por mes', () => {
    expect(suscripcionPorMes(120000, 'ANUAL')).toBe(10000)
    expect(suscripcionPorMes(5000, 'MENSUAL')).toBe(5000)
  })
})
