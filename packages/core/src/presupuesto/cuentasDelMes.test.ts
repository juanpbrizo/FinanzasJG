import { describe, expect, it } from 'vitest'
import { cuentasDelMes } from './cuentasDelMes'

describe('cuentasDelMes', () => {
  it('disponible suma el arrastre y sin asignar descuenta los fondos', () => {
    const c = cuentasDelMes({
      total_ingresos: 6108000,
      saldo_arrastrado: '4354398.10',
      total_presupuestado: 5350000,
      total_gastado: 1163262.08,
      arrastre_desde: '2026-12-01',
    })
    expect(c.disponible).toBe(10462398.1)
    expect(c.sinAsignar).toBe(5112398.1)
    expect(c.quedaGastar).toBe(4186737.92)
    expect(c.origenArrastre).toBe('diciembre')
  })

  it('sin asignar es negativo si se repartio de mas', () => {
    const c = cuentasDelMes({ total_ingresos: 100, total_presupuestado: 150 })
    expect(c.sinAsignar).toBe(-50)
    expect(c.origenArrastre).toBe('meses anteriores')
  })

  it('lo guardado en frascos no esta disponible, y lo que se saca vuelve', () => {
    const mes = { total_ingresos: 1000, saldo_arrastrado: 200, total_presupuestado: 500 }
    expect(cuentasDelMes({ ...mes, total_apartado: '300.00' })).toMatchObject({
      disponible: 900,
      sinAsignar: 400,
    })
    expect(cuentasDelMes({ ...mes, total_apartado: -100 })).toMatchObject({
      disponible: 1300,
      sinAsignar: 800,
    })
  })

  it('separa lo pagado de deudas de lo guardado en frascos', () => {
    expect(
      cuentasDelMes({ total_ingresos: 1000, total_apartado: 300, total_pagado_deudas: 180 }),
    ).toMatchObject({ disponible: 700, apartado: 120, pagadoDeudas: 180 })
  })

  it('sin resumen da todo en cero', () => {
    expect(cuentasDelMes(null)).toMatchObject({ disponible: 0, sinAsignar: 0, quedaGastar: 0 })
  })
})

it('sin fondos, lo que queda es la plata libre y no se reparte nada', () => {
  const cuentas = cuentasDelMes({
    total_ingresos: 1000,
    total_presupuestado: 900,
    total_gastado: 200,
    sinFondos: { libre: '750.00', guardado_en_fondos: 50 },
  })
  expect(cuentas).toMatchObject({
    disponible: 1000,
    enFondos: 0,
    sinAsignar: 750,
    quedaGastar: 750,
    guardadoEnFondos: 50,
    sinFondos: true,
  })
})
