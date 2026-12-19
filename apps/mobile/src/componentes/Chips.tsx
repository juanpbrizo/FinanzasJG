import { Pressable, ScrollView, Text } from 'react-native'
import { fuente, useColores } from '../lib/tema'

export interface OpcionChip {
  valor: string
  etiqueta: string
}

/** Fila horizontal de opciones; reemplaza al <select> de la web. */
export function Chips({
  opciones,
  valor,
  onCambio,
  etiquetaAccesible,
}: {
  opciones: OpcionChip[]
  valor: string
  onCambio: (valor: string) => void
  etiquetaAccesible: string
}) {
  const c = useColores()
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={etiquetaAccesible}
      contentContainerStyle={{ gap: 8 }}
    >
      {opciones.map((o) => {
        const activo = o.valor === valor
        return (
          <Pressable
            key={o.valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: activo }}
            onPress={() => onCambio(o.valor)}
            style={({ pressed }) => ({
              height: 40,
              justifyContent: 'center',
              paddingHorizontal: 16,
              borderRadius: 999,
              backgroundColor: activo ? c.seleccion : c.suave,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text
              style={[
                { color: activo ? c.sobreSeleccion : c.textoSuave, fontSize: 14 },
                fuente('700'),
              ]}
            >
              {o.etiqueta}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
