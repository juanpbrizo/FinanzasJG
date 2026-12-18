import { describe, expect, it } from 'vitest'
import { armarFilas, detectarColumnas, leerCsv, leerFecha, leerNumero } from './tabla'

describe('leerNumero', () => {
  it('entiende formatos argentinos y de Excel', () => {
    expect(leerNumero('1.234,56')).toBe(1234.56)
    expect(leerNumero('-1.234,56')).toBe(-1234.56)
    expect(leerNumero('$ -50')).toBe(-50)
    expect(leerNumero('1,234.56')).toBe(1234.56)
    expect(leerNumero('(500,00)')).toBe(-500)
    expect(leerNumero('12.500')).toBe(12500)
    expect(leerNumero('700-')).toBe(-700)
    expect(leerNumero(99.5)).toBe(99.5)
    expect(leerNumero('abc')).toBeNull()
    expect(leerNumero('')).toBeNull()
  })
})

describe('leerFecha', () => {
  it('acepta los formatos comunes y rechaza fechas imposibles', () => {
    expect(leerFecha('05/12/2026')).toBe('2026-12-05')
    expect(leerFecha('5-1-26')).toBe('2026-01-05')
    expect(leerFecha('2026-12-05 10:30')).toBe('2026-12-05')
    expect(leerFecha(new Date(Date.UTC(2026, 11, 5)))).toBe('2026-12-05')
    expect(leerFecha('31/02/2026')).toBeNull()
    expect(leerFecha('Saldo')).toBeNull()
  })
})

describe('leerCsv', () => {
  it('detecta punto y coma y respeta comillas', () => {
    const csv = '\uFEFFFecha;Concepto;Importe\r\n01/12/2026;"Pago; luz";-1.500,00\r\n\r\n'
    expect(leerCsv(csv)).toEqual([
      ['Fecha', 'Concepto', 'Importe'],
      ['01/12/2026', 'Pago; luz', '-1.500,00'],
    ])
  })
  it('detecta comas', () => {
    expect(leerCsv('a,b\n"1,5",2')).toEqual([
      ['a', 'b'],
      ['1,5', '2'],
    ])
  })
})

describe('detectarColumnas y armarFilas', () => {
  it('extracto con importe con signo y lineas de encabezado', () => {
    const tabla = [
      ['Banco Ejemplo', '', ''],
      ['Fecha', 'Descripción', 'Importe', 'Saldo'],
      ['01/12/2026', 'Sueldo', '300.000,00', '1'],
      ['02/12/2026', 'Coto', '-45.000,50', '1'],
      ['', 'Saldo final', '', ''],
    ]
    const col = detectarColumnas(tabla)
    expect(col).toMatchObject({ filaEncabezado: 1, fecha: 0, descripcion: 1, monto: 2 })
    const { filas, descartadas } = armarFilas(tabla, col!, true)
    expect(descartadas).toBe(1)
    expect(filas).toEqual([
      { fila: 2, fecha: '2026-12-01', descripcion: 'Sueldo', monto: 300000, tipo: 'ingreso' },
      { fila: 3, fecha: '2026-12-02', descripcion: 'Coto', monto: 45000.5, tipo: 'gasto' },
    ])
  })
  it('columnas de debito y credito', () => {
    const tabla = [
      ['Fecha', 'Concepto', 'Débito', 'Crédito'],
      ['03/12/2026', 'Farmacia', '2.000', ''],
      ['04/12/2026', 'Transferencia recibida', '', '10.000'],
    ]
    const col = detectarColumnas(tabla)!
    expect(col.monto).toBeNull()
    const { filas } = armarFilas(tabla, col, true)
    expect(filas.map((f) => [f.tipo, f.monto])).toEqual([
      ['gasto', 2000],
      ['ingreso', 10000],
    ])
  })
  it('resumen de tarjeta con gastos positivos', () => {
    const tabla = [
      ['Fecha', 'Comercio', 'Pesos'],
      ['10/11/2026', 'Netflix', '9.000'],
      ['15/11/2026', 'Su pago', '-100.000'],
    ]
    const { filas } = armarFilas(tabla, detectarColumnas(tabla)!, false)
    expect(filas.map((f) => f.tipo)).toEqual(['gasto', 'ingreso'])
  })
})
