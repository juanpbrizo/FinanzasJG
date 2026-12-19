import type Ionicons from '@expo/vector-icons/Ionicons'
import { useColorScheme } from 'react-native'

export type NombreIcono = keyof typeof Ionicons.glyphMap

export interface Identidad {
  icono: NombreIcono
  /** Color del ícono y de la barra. */
  color: string
  /** Fondo del cuadradito del ícono. */
  fondo: string
}

type Tono = 'azul' | 'violeta' | 'naranja' | 'verde' | 'rosa' | 'celeste'

const TONOS: Record<Tono, { claro: [string, string]; oscuro: [string, string] }> = {
  azul: { claro: ['#2563EB', '#E8F0FE'], oscuro: ['#7AA7FF', '#1B2B4D'] },
  violeta: { claro: ['#7C3AED', '#F1ECFE'], oscuro: ['#B69CFF', '#2A2150'] },
  naranja: { claro: ['#EA580C', '#FDEEE4'], oscuro: ['#FB923C', '#3A2416'] },
  verde: { claro: ['#047857', '#E7F6EF'], oscuro: ['#34D399', '#0F3328'] },
  rosa: { claro: ['#DB2777', '#FCE8F1'], oscuro: ['#F472B6', '#3A1A2B'] },
  celeste: { claro: ['#0369A1', '#E0F2FE'], oscuro: ['#38BDF8', '#0C2A3D'] },
}

/** Palabras del nombre de un fondo que eligen su ícono y su color. */
const REGLAS: { palabras: string[]; icono: NombreIcono; tono: Tono }[] = [
  {
    palabras: ['casa', 'hogar', 'alquiler', 'expensa', 'servicio'],
    icono: 'home-outline',
    tono: 'azul',
  },
  {
    palabras: ['ahorro', 'inversi', 'reserva', 'fondo de emergencia'],
    icono: 'leaf-outline',
    tono: 'verde',
  },
  {
    palabras: ['ocio', 'salida', 'diversi', 'entreten', 'viaje', 'vacacion'],
    icono: 'film-outline',
    tono: 'violeta',
  },
  {
    palabras: ['transporte', 'auto', 'nafta', 'movilidad', 'colectivo'],
    icono: 'car-outline',
    tono: 'naranja',
  },
  {
    palabras: ['salud', 'medic', 'farmacia', 'prepaga', 'gimnasio'],
    icono: 'heart-outline',
    tono: 'rosa',
  },
  { palabras: ['super', 'comida', 'aliment', 'mercado'], icono: 'cart-outline', tono: 'azul' },
  { palabras: ['educa', 'curso', 'colegio', 'facultad'], icono: 'school-outline', tono: 'celeste' },
  { palabras: ['mascota', 'perro', 'gato'], icono: 'paw-outline', tono: 'naranja' },
  { palabras: ['regalo', 'cumple'], icono: 'gift-outline', tono: 'rosa' },
]

const ROTACION: Tono[] = ['azul', 'violeta', 'naranja', 'verde', 'rosa', 'celeste']

function sinAcentos(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Ícono y tono de un fondo según su nombre; si no reconoce el nombre, rota los tonos. */
export function identidadFondo(nombre: string, oscuro = false): Identidad {
  const n = sinAcentos(nombre ?? '')
  const regla = REGLAS.find((r) => r.palabras.some((p) => n.includes(p)))
  let tono: Tono
  let icono: NombreIcono
  if (regla) {
    tono = regla.tono
    icono = regla.icono
  } else {
    let h = 0
    for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    tono = ROTACION[h % ROTACION.length]
    icono = 'wallet-outline'
  }
  const [color, fondo] = TONOS[tono][oscuro ? 'oscuro' : 'claro']
  return { icono, color, fondo }
}

export function useIdentidadFondo() {
  const oscuro = useColorScheme() === 'dark'
  return (nombre: string) => identidadFondo(nombre, oscuro)
}

/** Identidad fija para ingresos (flecha verde). */
export function identidadIngreso(oscuro = false): Identidad {
  const [color, fondo] = TONOS.verde[oscuro ? 'oscuro' : 'claro']
  return { icono: 'arrow-down-outline', color, fondo }
}

/** Colores de un tono de la paleta, según el modo claro u oscuro. */
export function useTono() {
  const oscuro = useColorScheme() === 'dark'
  return (tono: Tono) => {
    const [color, fondo] = TONOS[tono][oscuro ? 'oscuro' : 'claro']
    return { color, fondo }
  }
}

/** Colores de tarjeta: oscuros y saturados para que el texto blanco se lea bien. */
const COLORES_TARJETA = [
  '#0F172A',
  '#065F46',
  '#5B21B6',
  '#C2410C',
  '#1D4ED8',
  '#9D174D',
  '#0369A1',
  '#B91C1C',
]

const BANCOS: { palabras: string[]; color: string }[] = [
  { palabras: ['galicia', 'naranja'], color: '#C2410C' },
  { palabras: ['santander', 'icbc', 'hsbc'], color: '#B91C1C' },
  { palabras: ['nacion', 'mercado pago', 'mercadopago'], color: '#0369A1' },
  { palabras: ['bbva', 'frances', 'macro', 'patagonia'], color: '#1D4ED8' },
  { palabras: ['brubank', 'uala', 'naranja x'], color: '#5B21B6' },
  { palabras: ['provincia', 'ciudad', 'credicoop'], color: '#065F46' },
]

/** Color de fondo de una tarjeta según el banco que aparece en su nombre o entidad. */
export function colorTarjeta(texto: string): string {
  const n = sinAcentos(texto ?? '')
  const banco = BANCOS.find((b) => b.palabras.some((p) => n.includes(p)))
  if (banco) return banco.color
  let h = 0
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORES_TARJETA[h % COLORES_TARJETA.length]
}
