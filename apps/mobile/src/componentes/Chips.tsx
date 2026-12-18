import { Pressable, ScrollView, Text } from 'react-native'
import { useColores } from '../lib/tema'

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
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: activo ? c.primario : c.borde,
              backgroundColor: activo ? c.primario : c.tarjeta,
            }}
          >
            <Text style={{ color: activo ? c.sobrePrimario : c.texto, fontSize: 14 }}>
              {o.etiqueta}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
