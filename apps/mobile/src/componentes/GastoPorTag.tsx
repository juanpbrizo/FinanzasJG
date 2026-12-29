import Ionicons from '@expo/vector-icons/Ionicons'
import { useMemo } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { gastoPorTag } from '@finanzasjg/core/tags/tags'
import { useTono } from '../lib/identidad'
import { sinCentavos } from '../lib/plata'
import { useColores } from '../lib/tema'
import { BarraConsumo, Tarjeta, Texto } from './ui'

const porcentaje = (n: number) => (n > 0 && n < 1 ? 'menos de 1 %' : `${Math.round(n)} %`)

/** Lo gastado en el mes por tag (la categoría de cada gasto), de mayor a menor. */
export function GastoPorTag({
  fondos,
  periodo,
  titulo,
}: {
  fondos: Parameters<typeof gastoPorTag>[0]
  periodo: string
  titulo: string
}) {
  const c = useColores()
  const color = useTono()('azul').color
  const tags = useMemo(() => gastoPorTag(fondos), [fondos])
  if (!tags.length) return null
  const mayor = tags[0].total

  return (
    <Tarjeta style={{ gap: 2 }}>
      <Texto variante="subtitulo" style={{ paddingBottom: 4 }}>
        {titulo}
      </Texto>
      {tags.map((t) => (
        <Pressable
          key={t.clave}
          accessibilityRole="button"
          accessibilityLabel={`${t.nombre}: ${sinCentavos(t.total)}, ${porcentaje(t.porcentaje)}`}
          accessibilityHint="Ver los gastos"
          onPress={() =>
            router.push({
              pathname: '/tag',
              params: { periodo, clave: t.clave, nombre: t.nombre },
            })
          }
          style={({ pressed }) => ({
            minHeight: 48,
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 6,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Texto numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>
              {t.nombre}
            </Texto>
            <Texto variante="chico" tenue>
              {porcentaje(t.porcentaje)}
            </Texto>
            <Texto style={{ fontWeight: '800' }}>{sinCentavos(t.total)}</Texto>
            <Ionicons name="chevron-forward" size={16} color={c.textoTenue} />
          </View>
          <BarraConsumo
            porcentaje={mayor > 0 ? (t.total / mayor) * 100 : 0}
            nivel="ok"
            color={color}
          />
        </Pressable>
      ))}
    </Tarjeta>
  )
}
