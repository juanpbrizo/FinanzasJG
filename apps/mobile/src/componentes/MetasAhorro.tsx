import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatMonthLabel, hoyLocal } from '@finanzasjg/core/formatters'
import { calcularMeta } from '@finanzasjg/core/metas/calcular'
import { useMetas } from '@finanzasjg/core/metas/hooks'
import { useColores } from '../lib/tema'
import { Tarjeta, Texto } from './ui'

/** F3: avance de las metas de los fondos de ahorro e inversion. */
export function MetasAhorro() {
  const c = useColores()
  const { data: metas } = useMetas()
  if (!metas?.length) return null

  return (
    <Tarjeta>
      <Texto variante="subtitulo">Metas de ahorro</Texto>
      {metas.map((m) => {
        const abrir = () => router.push({ pathname: '/meta', params: { id: m.plantillaId } })
        if (!m.objetivo) {
          return (
            <Pressable
              key={m.plantillaId}
              accessibilityRole="button"
              onPress={abrir}
              style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
            >
              <Texto>
                {m.nombre}: {formatCurrency(m.acumulado)}
              </Texto>
              <Texto style={{ fontWeight: '600' }}>Ponerle meta</Texto>
            </Pressable>
          )
        }
        const e = calcularMeta({
          objetivo: m.objetivo,
          acumulado: m.acumulado,
          fecha: m.fecha,
          aporteMensual: m.aporteMensual,
          hoy: hoyLocal(),
        })
        const detalle = e.alcanzada
          ? '¡Meta cumplida!'
          : e.vencida
            ? `Se pasó la fecha; faltan ${formatCurrency(e.faltan)}.`
            : e.aporteSugerido != null && m.fecha
              ? `Para ${formatMonthLabel(m.fecha)}: ${formatCurrency(e.aporteSugerido)} por mes.`
              : e.mesesAlRitmo != null
                ? `Al ritmo actual llegás en ${e.mesesAlRitmo} ${e.mesesAlRitmo === 1 ? 'mes' : 'meses'}.`
                : 'Asignale plata todos los meses para avanzar.'
        return (
          <Pressable
            key={m.plantillaId}
            accessibilityRole="button"
            accessibilityHint="Editar la meta"
            onPress={abrir}
            style={({ pressed }) => ({ gap: 4, opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texto>{m.nombre}</Texto>
              <Texto tenue>{Math.round(e.porcentaje)} %</Texto>
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(e.porcentaje) }}
              style={{ height: 8, borderRadius: 4, backgroundColor: c.borde, overflow: 'hidden' }}
            >
              <View
                style={{
                  width: `${e.porcentaje}%`,
                  height: '100%',
                  backgroundColor: e.alcanzada ? c.ok : e.vencida ? c.alerta : c.primario,
                }}
              />
            </View>
            <Texto variante="chico" tenue>
              {formatCurrency(e.acumulado)} de {formatCurrency(e.objetivo)} · {detalle}
            </Texto>
          </Pressable>
        )
      })}
    </Tarjeta>
  )
}
