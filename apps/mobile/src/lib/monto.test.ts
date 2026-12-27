import { describe, expect, it } from 'vitest'
import { formatearMontoEscrito, leerMonto, montoParaEditar } from './monto'

describe('leerMonto', () => {
  it('entiende coma decimal y punto de miles', () => {
    expect(leerMonto('1.234,56')).toBe(1234.56)
    expect(leerMonto('1234,5')).toBe(1234.5)
    expect(leerMonto('1.234')).toBe(1234)
    expect(leerMonto('12.500.000')).toBe(12500000)
  })
  it('entiende punto decimal sin coma', () => {
    expect(leerMonto('1234.56')).toBe(1234.56)
    expect(leerMonto(' 800 ')).toBe(800)
  })
  it('devuelve NaN si no hay numero', () => {
    expect(leerMonto('')).toBeNaN()
    expect(leerMonto('abc')).toBeNaN()
  })
})

/** Simula el teclado: agrega cada tecla al final de lo que muestra el campo. */
const teclear = (teclas: string, desde = '') =>
  [...teclas].reduce((campo, tecla) => formatearMontoEscrito(campo + tecla, campo), desde)
const borrar = (campo: string) => formatearMontoEscrito(campo.slice(0, -1), campo)

describe('formatearMontoEscrito', () => {
  it('agrega los puntos de miles mientras se escribe', () => {
    expect(teclear('999')).toBe('999')
    expect(teclear('100000')).toBe('100.000')
    expect(teclear('12500000')).toBe('12.500.000')
  })
  it('acepta coma o punto del teclado como coma decimal, con dos decimales', () => {
    expect(teclear('1234,567')).toBe('1.234,56')
    expect(teclear('1234.5')).toBe('1.234,5')
    expect(teclear(',5')).toBe('0,5')
    expect(teclear('12,3,4')).toBe('12,34')
  })
  it('reacomoda los puntos al borrar', () => {
    expect(borrar('1.234')).toBe('123')
    expect(borrar('1.234,')).toBe('1.234')
    expect(formatearMontoEscrito('1.', '1.234')).toBe('1')
    expect(borrar('5')).toBe('')
  })
  it('edita en el medio', () => {
    expect(formatearMontoEscrito('19.234', '1.234')).toBe('19.234')
    expect(formatearMontoEscrito('12.3.45', '12.345')).toBe('123,45')
    expect(formatearMontoEscrito('1234', '1.234')).toBe('1.234')
  })
  it('entiende montos pegados', () => {
    expect(formatearMontoEscrito('$ 1.234,56')).toBe('1.234,56')
    expect(formatearMontoEscrito('1234.56')).toBe('1.234,56')
    expect(formatearMontoEscrito('1,234.56')).toBe('1.234,56')
    expect(formatearMontoEscrito('100.000')).toBe('100.000')
  })
  it('quita ceros de mas y respeta el signo', () => {
    expect(teclear('007')).toBe('7')
    expect(teclear('-1500')).toBe('-1.500')
  })
  it('lo que muestra se lee como el mismo numero', () => {
    expect(leerMonto(teclear('100000'))).toBe(100000)
    expect(leerMonto(teclear('1234.5'))).toBe(1234.5)
    expect(leerMonto(teclear('1234,'))).toBe(1234)
    expect(leerMonto(teclear('-1500,25'))).toBe(-1500.25)
  })
})

describe('montoParaEditar', () => {
  it('muestra el monto guardado con puntos de miles', () => {
    expect(montoParaEditar(1234.5)).toBe('1.234,5')
    expect(montoParaEditar('100000')).toBe('100.000')
    expect(montoParaEditar(-2500)).toBe('-2.500')
    expect(montoParaEditar(0)).toBe('')
    expect(montoParaEditar(null)).toBe('')
  })
})
