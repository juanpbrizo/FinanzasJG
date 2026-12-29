import type { Database } from '../database.types'

type TipoFondo = Database['public']['Enums']['tipo_fondo']

export interface FondoSugerido {
  nombre: string
  tipo: TipoFondo
  categorias: string[]
  /** Parte del ingreso que se propone para este fondo. */
  porcentaje: number
  /** Viene marcado en el primer uso. Los marcados suman menos de 100. */
  incluido: boolean
}

/**
 * Fondos que se proponen en el primer uso. Son un punto de partida para no
 * arrancar de una pantalla vacia: la persona los cambia antes de confirmar.
 */
export const FONDOS_SUGERIDOS: FondoSugerido[] = [
  {
    nombre: 'Casa',
    tipo: 'gasto',
    categorias: ['Alquiler y expensas', 'Servicios', 'Internet y celular', 'Arreglos'],
    porcentaje: 30,
    incluido: true,
  },
  {
    nombre: 'Comida',
    tipo: 'gasto',
    categorias: ['Supermercado', 'Verdulería y carnicería', 'Delivery'],
    porcentaje: 20,
    incluido: true,
  },
  {
    nombre: 'Transporte',
    tipo: 'gasto',
    categorias: ['Colectivo y tren', 'Nafta', 'Taxi y apps', 'Mantenimiento'],
    porcentaje: 10,
    incluido: true,
  },
  {
    nombre: 'Salud',
    tipo: 'gasto',
    categorias: ['Prepaga', 'Farmacia', 'Gimnasio'],
    porcentaje: 5,
    incluido: true,
  },
  {
    nombre: 'Salidas y gustos',
    tipo: 'gasto',
    categorias: ['Salidas', 'Suscripciones', 'Ropa', 'Regalos'],
    porcentaje: 15,
    incluido: true,
  },
  {
    nombre: 'Ahorro',
    tipo: 'ahorro',
    categorias: ['Ahorro del mes'],
    porcentaje: 10,
    incluido: true,
  },
  {
    nombre: 'Educación',
    tipo: 'gasto',
    categorias: ['Cuotas', 'Cursos', 'Libros y útiles'],
    porcentaje: 10,
    incluido: false,
  },
  {
    nombre: 'Mascotas',
    tipo: 'gasto',
    categorias: ['Alimento', 'Veterinaria'],
    porcentaje: 5,
    incluido: false,
  },
  {
    nombre: 'Deudas',
    tipo: 'deuda',
    categorias: ['Préstamos'],
    porcentaje: 10,
    incluido: false,
  },
]

/**
 * Primer uso sin fondos: un solo fondo, sin tope, que guarda los tags. Se llama
 * como el que usa crear_tag() en la base, asi los tags nuevos van al mismo lugar.
 */
export const FONDO_DE_TAGS = {
  nombre: 'Gastos',
  tipo: 'gasto' as TipoFondo,
  categorias: [
    'Supermercado',
    'Alquiler y expensas',
    'Servicios',
    'Transporte',
    'Salud',
    'Salidas',
    'Ropa',
    'Otros',
  ],
  monto: 0,
}

/** Monto propuesto para un fondo, redondeado hacia abajo a miles. */
export function montoSugerido(ingreso: number, porcentaje: number): number {
  if (!Number.isFinite(ingreso) || ingreso <= 0) return 0
  const monto = (ingreso * porcentaje) / 100
  return monto < 1000 ? Math.floor(monto) : Math.floor(monto / 1000) * 1000
}
