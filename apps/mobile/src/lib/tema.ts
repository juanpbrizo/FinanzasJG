import { useColorScheme } from 'react-native'

const claro = {
  fondo: '#f1f5f9',
  tarjeta: '#ffffff',
  texto: '#0f172a',
  textoSuave: '#475569',
  textoTenue: '#64748b',
  borde: '#e2e8f0',
  primario: '#0f172a',
  sobrePrimario: '#ffffff',
  ok: '#10b981',
  alerta: '#f59e0b',
  peligro: '#ef4444',
  avisoFondo: '#fffbeb',
  avisoTexto: '#78350f',
  errorFondo: '#fef2f2',
  errorTexto: '#991b1b',
  okFondo: '#ecfdf5',
  okTexto: '#065f46',
}

export type Colores = typeof claro

const oscuro: Colores = {
  fondo: '#020617',
  tarjeta: '#0f172a',
  texto: '#f1f5f9',
  textoSuave: '#94a3b8',
  textoTenue: '#64748b',
  borde: '#1e293b',
  primario: '#e2e8f0',
  sobrePrimario: '#0f172a',
  ok: '#34d399',
  alerta: '#fbbf24',
  peligro: '#f87171',
  avisoFondo: '#422006',
  avisoTexto: '#fcd34d',
  errorFondo: '#450a0a',
  errorTexto: '#fca5a5',
  okFondo: '#022c22',
  okTexto: '#6ee7b7',
}

/** Colores segun el modo claro/oscuro del telefono. */
export function useColores(): Colores {
  return useColorScheme() === 'dark' ? oscuro : claro
}
