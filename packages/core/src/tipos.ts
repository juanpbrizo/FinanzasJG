import type { Database } from './database.types'

type Esquema = Database['public']

/** Fila de una tabla, por ejemplo Fila<'movimientos'>. */
export type Fila<T extends keyof Esquema['Tables']> = Esquema['Tables'][T]['Row']
export type NuevaFila<T extends keyof Esquema['Tables']> = Esquema['Tables'][T]['Insert']
export type CambiosFila<T extends keyof Esquema['Tables']> = Esquema['Tables'][T]['Update']
export type FilaVista<V extends keyof Esquema['Views']> = Esquema['Views'][V]['Row']
export type Enum<E extends keyof Esquema['Enums']> = Esquema['Enums'][E]

export type MedioPago = Enum<'medio_pago'>
export type TipoFondo = Enum<'tipo_fondo'>
export type EstadoPeriodo = Enum<'estado_periodo'>

/** Fecha 'YYYY-MM-DD'. Un periodo es siempre el dia 1 del mes. */
export type FechaISO = string
export type Periodo = string
