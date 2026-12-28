import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { Identidad } from '../lib/identidad'
import { fuente, useColores } from '../lib/tema'

export interface OpcionChip {
  valor: string
  etiqueta: string
  /** Ícono y color, para que un fondo se reconozca igual que en el resto de la app. */
  identidad?: Identidad
}

/**
 * Opciones para elegir una; reemplaza al <select> de la web. Se acomodan en
 * varios renglones para que se vean todas; con `deslizar` van en una sola fila.
 */
export function Chips({
  opciones,
  valor,
  onCambio,
  etiquetaAccesible,
  deslizar,
}: {
  opciones: OpcionChip[]
  valor: string
  onCambio: (valor: string) => void
  etiquetaAccesible: string
  deslizar?: boolean
}) {
  const c = useColores()
  const chips = opciones.map((o) => {
    const activo = o.valor === valor
    return (
      <Pressable
        key={o.valor}
        accessibilityRole="radio"
        accessibilityState={{ selected: activo, checked: activo }}
        onPress={() => onCambio(o.valor)}
        style={({ pressed }) => ({
          minHeight: 44,
          maxWidth: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          paddingHorizontal: 14,
          borderRadius: 14,
          borderWidth: 1.5,
          borderColor: activo ? c.seleccion : c.borde,
          backgroundColor: activo ? c.seleccion : c.tarjeta,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        {o.identidad && (
          <Ionicons
            name={o.identidad.icono}
            size={17}
            color={activo ? c.sobreSeleccion : o.identidad.color}
          />
        )}
        <Text
          numberOfLines={1}
          style={[
            { color: activo ? c.sobreSeleccion : c.texto, fontSize: 14, flexShrink: 1 },
            fuente('700'),
          ]}
        >
          {o.etiqueta}
        </Text>
      </Pressable>
    )
  })

  if (!deslizar)
    return (
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={etiquetaAccesible}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      >
        {chips}
      </View>
    )
  return (
    // Los márgenes negativos dejan que la fila llegue al borde de la pantalla.
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={etiquetaAccesible}
      style={{ marginHorizontal: -20, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
    >
      {chips}
    </ScrollView>
  )
}
