import { useColorScheme, type TextStyle } from 'react-native'

/**
 * Paleta del diseño nuevo: tinta azul noche, esmeralda del ícono como color
 * de marca, ámbar para alertas y rojo al pasarse. Todos los textos cumplen
 * contraste AA sobre su fondo.
 */
const claro = {
  fondo: '#F3F5F4',
  tarjeta: '#FFFFFF',
  /** Fondo de campos, chips inactivos y filas internas de una tarjeta. */
  suave: '#F1F4F3',
  texto: '#0F172A',
  textoSuave: '#475569',
  textoTenue: '#64748B',
  borde: '#E5E9E7',
  /** Botones principales y acentos: el esmeralda del ícono. */
  primario: '#047857',
  sobrePrimario: '#FFFFFF',
  primarioSuave: '#E7F6EF',
  sobrePrimarioSuave: '#065F46',
  /** Tarjeta destacada (resumen del mes, total de cuentas, tarjeta de crédito). */
  destacado: '#0F172A',
  sobreDestacado: '#FFFFFF',
  sobreDestacadoSuave: '#CBD5E1',
  acentoDestacado: '#A7F3D0',
  pistaDestacado: '#1E293B',
  /** Chip seleccionado. */
  seleccion: '#0F172A',
  sobreSeleccion: '#FFFFFF',
  ok: '#10B981',
  okTexto: '#047857',
  alerta: '#F59E0B',
  alertaTexto: '#B45309',
  peligro: '#DC2626',
  avisoFondo: '#FEF3E2',
  avisoIcono: '#FDE2B8',
  avisoTexto: '#92400E',
  errorFondo: '#FDECEC',
  errorTexto: '#991B1B',
  okFondo: '#E7F6EF',
  pista: '#E5E9E7',
  sombra: '#0F172A',
}

export type Colores = typeof claro

const oscuro: Colores = {
  fondo: '#0B1220',
  tarjeta: '#131C2E',
  suave: '#1B2538',
  texto: '#E8EDF5',
  textoSuave: '#CBD5E1',
  textoTenue: '#94A3B8',
  borde: '#24304A',
  primario: '#34D399',
  sobrePrimario: '#04291F',
  primarioSuave: '#0F3328',
  sobrePrimarioSuave: '#6EE7B7',
  destacado: '#064E3B',
  sobreDestacado: '#FFFFFF',
  sobreDestacadoSuave: '#D1FAE5',
  acentoDestacado: '#A7F3D0',
  pistaDestacado: '#065F46',
  seleccion: '#E8EDF5',
  sobreSeleccion: '#0B1220',
  ok: '#34D399',
  okTexto: '#34D399',
  alerta: '#FBBF24',
  alertaTexto: '#FBBF24',
  peligro: '#F87171',
  avisoFondo: '#2B2111',
  avisoIcono: '#3D2E12',
  avisoTexto: '#FCD34D',
  errorFondo: '#3B1219',
  errorTexto: '#FCA5A5',
  okFondo: '#0F3328',
  pista: '#24304A',
  sombra: '#000000',
}

/** Colores segun el modo claro/oscuro del telefono. */
export function useColores(): Colores {
  return useColorScheme() === 'dark' ? oscuro : claro
}

/** Familias de Manrope cargadas en el layout raiz, por peso. */
export const FUENTES = {
  regular: 'Manrope_400Regular',
  medio: 'Manrope_500Medium',
  semi: 'Manrope_600SemiBold',
  negrita: 'Manrope_700Bold',
  extra: 'Manrope_800ExtraBold',
} as const

/**
 * Devuelve la familia que corresponde a un peso. En Android una fuente
 * propia no cambia de grosor con fontWeight: hay que elegir la familia.
 */
export function fuente(peso: TextStyle['fontWeight'] = '500'): TextStyle {
  const n = peso === 'bold' ? 700 : peso === 'normal' ? 400 : Number(peso) || 500
  const fontFamily =
    n >= 800
      ? FUENTES.extra
      : n >= 700
        ? FUENTES.negrita
        : n >= 600
          ? FUENTES.semi
          : n >= 500
            ? FUENTES.medio
            : FUENTES.regular
  return { fontFamily, fontVariant: ['tabular-nums'] }
}

/** Sombra suave de las tarjetas (iOS) y su elevacion equivalente (Android). */
export function sombraSuave(c: Colores) {
  return {
    shadowColor: c.sombra,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  } as const
}
