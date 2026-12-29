import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency, formatMonthLabel, hoyLocal } from '@finanzasjg/core/formatters'
import { calcularMeta } from '@finanzasjg/core/metas/calcular'
import { useMetas } from '@finanzasjg/core/metas/hooks'
import { sinCentavos } from '../lib/plata'
import { useColores } from '../lib/tema'
import { BarraConsumo, Tarjeta, Texto } from './ui'

/** F3: avance de las metas de los fondos de ahorro e inversion. */
export function MetasAhorro() {
  const c = useColores()
  const { data: metas } = useMetas()
  if (!metas?.length) return null

  return (
    <Tarjeta>
      <Texto variante="subtitulo">Metas de tus fondos</Texto>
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
              <Texto style={{ fontWeight: '700', color: c.okTexto }}>Ponerle meta</Texto>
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
            ? `Se pasó la fecha; faltan ${sinCentavos(e.faltan)}.`
            : e.aporteSugerido != null && m.fecha
              ? `Para ${formatMonthLabel(m.fecha)}: ${sinCentavos(e.aporteSugerido)} por mes.`
              : e.mesesAlRitmo != null
                ? `Al ritmo actual llegás en ${e.mesesAlRitmo} ${e.mesesAlRitmo === 1 ? 'mes' : 'meses'}.`
                : 'Asignale plata todos los meses para avanzar.'
        return (
          <Pressable
            key={m.plantillaId}
            accessibilityRole="button"
            accessibilityHint="Editar la meta"
            onPress={abrir}
            style={({ pressed }) => ({ gap: 7, paddingVertical: 4, opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texto style={{ fontWeight: '700' }}>{m.nombre}</Texto>
              <Texto tenue>{Math.round(e.porcentaje)} %</Texto>
            </View>
            <BarraConsumo
              porcentaje={e.porcentaje}
              nivel="ok"
              color={e.vencida && !e.alcanzada ? c.alerta : c.primario}
            />
            <Texto variante="chico" tenue>
              {sinCentavos(e.acumulado)} de {sinCentavos(e.objetivo)} · {detalle}
            </Texto>
          </Pressable>
        )
      })}
    </Tarjeta>
  )
}
