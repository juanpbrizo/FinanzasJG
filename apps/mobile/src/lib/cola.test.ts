import { describe, expect, it, vi } from 'vitest'
import { esErrorDeRed, nuevoPendiente, procesarCola } from './cola'

const datos = (descripcion: string) => ({
  categoria_mensual_id: 'c-1',
  descripcion,
  monto: 100,
  fecha_transaccion: '2026-12-18',
})

const errorRed = () => new TypeError('Network request failed')

describe('esErrorDeRed', () => {
  it('reconoce fallas de conexion', () => {
    expect(esErrorDeRed(errorRed())).toBe(true)
    expect(esErrorDeRed({ name: 'AuthRetryableFetchError', message: '' })).toBe(true)
    expect(esErrorDeRed(new TypeError('Failed to fetch'))).toBe(true)
  })
  it('no confunde rechazos de la base con falta de red', () => {
    expect(esErrorDeRed({ message: 'El período está cerrado', code: 'P0001' })).toBe(false)
    expect(esErrorDeRed(null)).toBe(false)
  })
})

describe('procesarCola', () => {
  it('sube todo cuando hay conexion', async () => {
    const enviar = vi.fn().mockResolvedValue({})
    const cola = [nuevoPendiente(datos('a'), 'A'), nuevoPendiente(datos('b'), 'B')]
    const r = await procesarCola(cola, enviar)
    expect(r).toEqual({ restantes: [], enviados: 2 })
    expect(enviar.mock.calls.map((c) => c[0].descripcion)).toEqual(['a', 'b'])
  })

  it('se corta en el primer error de red y conserva el orden', async () => {
    const enviar = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(errorRed())
    const cola = ['a', 'b', 'c'].map((d) => nuevoPendiente(datos(d), d))
    const r = await procesarCola(cola, enviar)
    expect(r.enviados).toBe(1)
    expect(r.restantes.map((p) => p.datos.descripcion)).toEqual(['b', 'c'])
    expect(enviar).toHaveBeenCalledTimes(2)
  })

  it('marca los rechazos y no los reintenta', async () => {
    const enviar = vi.fn().mockRejectedValueOnce(new Error('Mes cerrado')).mockResolvedValue({})
    const cola = ['a', 'b'].map((d) => nuevoPendiente(datos(d), d))
    const r = await procesarCola(cola, enviar)
    expect(r.enviados).toBe(1)
    expect(r.restantes).toHaveLength(1)
    expect(r.restantes[0].error).toBe('Mes cerrado')

    const otra = await procesarCola(r.restantes, enviar)
    expect(otra.enviados).toBe(0)
    expect(enviar).toHaveBeenCalledTimes(2)
  })
})
