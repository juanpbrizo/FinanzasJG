import { describe, expect, it } from 'vitest'
import { decodificarTexto, esUtf8 } from './texto'

describe('decodificarTexto', () => {
  it('lee UTF-8', () => {
    const bytes = new TextEncoder().encode('Fecha;Descripción;Importe\n03/12/2026;Café;-1.500,00')
    expect(esUtf8(bytes)).toBe(true)
    expect(decodificarTexto(bytes)).toContain('Descripción')
  })
  it('lee Latin-1 / Windows-1252 de los bancos', () => {
    // "Descripción €" en Windows-1252
    const bytes = Uint8Array.from([
      0x44, 0x65, 0x73, 0x63, 0x72, 0x69, 0x70, 0x63, 0x69, 0xf3, 0x6e, 0x20, 0x80,
    ])
    expect(esUtf8(bytes)).toBe(false)
    expect(decodificarTexto(bytes)).toBe('Descripción €')
  })
  it('detecta una secuencia UTF-8 cortada al final', () => {
    expect(esUtf8(Uint8Array.from([0x61, 0xc3]))).toBe(false)
  })
})
