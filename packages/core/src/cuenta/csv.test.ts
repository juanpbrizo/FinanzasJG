import { describe, expect, it } from 'vitest'
import { armarCsv, type FilaExportada } from './csv'

const fila = (cambios: Partial<FilaExportada> = {}): FilaExportada => ({
  fecha: '2026-12-01',
  tipo: 'Gasto',
  descripcion: 'Coto',
  fondo: 'Casa',
  categoria: 'Super',
  medioPago: 'debito',
  monto: 1234.5,
  montoDolares: null,
  cuota: '',
  ...cambios,
})

describe('armarCsv', () => {
  it('usa punto y coma, coma decimal y ordena por fecha', () => {
    const lineas = armarCsv([fila(), fila({ fecha: '2026-12-05', cuota: '1/3' })]).split('\r\n')
    expect(lineas[0].startsWith('\uFEFFFecha;Tipo;')).toBe(true)
    expect(lineas[1]).toBe('2026-12-05;Gasto;Coto;Casa;Super;debito;1234,50;;1/3')
    expect(lineas[2]).toBe('2026-12-01;Gasto;Coto;Casa;Super;debito;1234,50;;')
  })

  it('protege separadores, comillas y fórmulas', () => {
    const csv = armarCsv([fila({ descripcion: 'Bar "El 9"; café', fondo: '=1+1' })])
    expect(csv).toContain('"Bar ""El 9""; café"')
    expect(csv).toContain("'=1+1")
  })
})
