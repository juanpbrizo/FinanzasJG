import { Pressable, Text, View } from 'react-native'
import { fuente, sombraSuave, useColores } from '../lib/tema'

/** Selector de 2 o 3 opciones que se excluyen (Pesos / Dólares, Gasto / Ingreso). */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  etiquetaAccesible,
  desactivado,
  compacto,
}: {
  opciones: { valor: T; etiqueta: string }[]
  valor: T
  onCambio: (valor: T) => void
  etiquetaAccesible: string
  desactivado?: boolean
  compacto?: boolean
}) {
  const c = useColores()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiquetaAccesible}
      style={{
        flexDirection: 'row',
        padding: 4,
        borderRadius: compacto ? 12 : 16,
        backgroundColor: c.pista,
        opacity: desactivado ? 0.6 : 1,
      }}
    >
      {opciones.map((o) => {
        const activo = o.valor === valor
        return (
          <Pressable
            key={o.valor}
            accessibilityRole="radio"
            accessibilityState={{ checked: activo, disabled: !!desactivado }}
            disabled={desactivado}
            hitSlop={compacto ? { top: 8, bottom: 8 } : undefined}
            onPress={() => onCambio(o.valor)}
            style={[
              {
                flexGrow: compacto ? 0 : 1,
                flexShrink: 1,
                height: compacto ? 32 : 40,
                paddingHorizontal: compacto ? 12 : 8,
                borderRadius: compacto ? 9 : 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: activo ? c.tarjeta : 'transparent',
              },
              activo ? sombraSuave(c) : null,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                { fontSize: compacto ? 13 : 14, color: activo ? c.texto : c.textoSuave },
                fuente(activo ? '800' : '600'),
              ]}
            >
              {o.etiqueta}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
