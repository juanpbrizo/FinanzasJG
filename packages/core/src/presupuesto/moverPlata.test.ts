import { describe, expect, it } from 'vitest'
import { SIN_ASIGNAR, errorAlMover, faltanteDelFondo, origenesDePlata } from './moverPlata'

const fondo = (id: string, presupuesto: number, gastado: number) => ({
  id,
  nombre: id,
  monto_presupuestado: presupuesto,
  categorias_mensuales: [{ movimientos: [{ monto: gastado }] }],
})
const fondos = [fondo('Casa', 100, 130.1), fondo('Ocio', 50, 20)]
const origenes = origenesDePlata({ total_ingresos: 200, total_presupuestado: 150 }, fondos)

describe('moverPlata', () => {
  it('ofrece primero lo sin asignar y nunca un disponible negativo', () => {
    expect(origenes).toEqual([
      { id: SIN_ASIGNAR, nombre: 'Sin asignar', disponible: 50 },
      { id: 'Casa', nombre: 'Casa', disponible: 0 },
      { id: 'Ocio', nombre: 'Ocio', disponible: 30 },
    ])
  })

  it('si se repartio de mas, no hay nada sin asignar para mover', () => {
    expect(
      origenesDePlata({ total_ingresos: 100, total_presupuestado: 150 }, [])[0].disponible,
    ).toBe(0)
  })

  it('calcula lo que falta para cubrir el fondo pasado', () => {
    expect(faltanteDelFondo(fondos[0])).toBe(30.1)
    expect(faltanteDelFondo(fondos[1])).toBe(0)
  })

  it('valida el movimiento', () => {
    const mov = { origenId: SIN_ASIGNAR, destinoId: 'Casa', monto: 50 }
    expect(errorAlMover(origenes, mov)).toBeNull()
    expect(errorAlMover(origenes, { ...mov, monto: 50.01 })).toMatch(/No alcanza/)
    expect(errorAlMover(origenes, { ...mov, monto: NaN })).toMatch(/mayor a 0/)
    expect(errorAlMover(origenes, { ...mov, origenId: '' })).toMatch(/de dónde/)
    expect(errorAlMover(origenes, { ...mov, destinoId: '' })).toMatch(/qué fondo/)
    expect(errorAlMover(origenes, { ...mov, origenId: 'Casa' })).toMatch(/distintos/)
  })
})

it('sin fondos la plata sale de un solo lugar', () => {
  expect(
    origenesDePlata({ total_ingresos: 100, sinFondos: { libre: 60 } }, [
      { id: 'f', nombre: 'Casa', monto_presupuestado: 40 },
    ]),
  ).toEqual([{ id: SIN_ASIGNAR, nombre: 'Plata disponible', disponible: 60 }])
})
