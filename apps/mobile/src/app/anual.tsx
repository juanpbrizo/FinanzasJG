import { useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useAnalyticsAnual } from '@finanzasjg/core/presupuesto/hooks'
import { useInflacion } from '@finanzasjg/core/inflacion/hooks'
import { factoresPesosDeHoy } from '@finanzasjg/core/inflacion/ipc'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { Chips } from '../componentes/Chips'
import { Cargando, Tarjeta, Texto } from '../componentes/ui'
import { useColores } from '../lib/tema'

const SERIES = [
  { clave: 'gastado', campo: 'total_gastado', nombre: 'Gastado', color: '#6366f1' },
  {
    clave: 'ahorro',
    campo: 'monto_ahorro_inversion',
    nombre: 'Ahorro/Inversión',
    color: '#10b981',
  },
  { clave: 'deuda', campo: 'deuda_tc_comprometida', nombre: 'Deuda TC', color: '#ef4444' },
] as const

type Clave = (typeof SERIES)[number]['clave']

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** '2026-11-01' -> 'nov 26' */
const mesCorto = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(2, 4)}`
const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })
const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

const ALTO = 180

/** Evolucion de los ultimos 12 meses (igual que el grafico anual de la web, con A3). */
export default function PantallaAnual() {
  const c = useColores()
  const { data: anual, isLoading, error } = useAnalyticsAnual()
  const [ajustar, setAjustar] = useState(false)
  const inflacion = useInflacion({ enabled: ajustar })
  const base = periodoActual()
  const [elegido, setElegido] = useState<string | null>(null)

  const ajuste = useMemo(() => {
    if (!ajustar || !inflacion.data || !anual) return null
    return factoresPesosDeHoy(
      anual.map((m) => m.periodo),
      inflacion.data,
      base,
    )
  }, [ajustar, inflacion.data, anual, base])

  const meses = useMemo(
    () =>
      [...(anual ?? [])].reverse().map((m) => {
        const factor = ajuste?.factores[m.periodo] ?? 1
        const valores = {} as Record<Clave, number>
        for (const s of SERIES) valores[s.clave] = Math.round((m[s.campo] || 0) * factor)
        return { periodo: m.periodo, valores }
      }),
    [anual, ajuste],
  )

  if (isLoading) return <Cargando />
  if (error) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: c.fondo }}>
        <Texto style={{ color: c.errorTexto }}>
          No se pudo cargar el histórico: {error.message}
        </Texto>
      </View>
    )
  }

  const maximo = Math.max(1, ...meses.flatMap((m) => SERIES.map((s) => m.valores[s.clave])))
  const detalle = meses.find((m) => m.periodo === elegido) ?? meses[meses.length - 1]

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Chips
        etiquetaAccesible="Moneda del gráfico"
        opciones={[
          { valor: 'mes', etiqueta: 'Pesos de cada mes' },
          { valor: 'hoy', etiqueta: 'Pesos de hoy' },
        ]}
        valor={ajustar ? 'hoy' : 'mes'}
        onCambio={(v) => setAjustar(v === 'hoy')}
      />
      {ajustar && (
        <Texto variante="chico" tenue>
          {inflacion.isLoading && 'Buscando la inflación del INDEC...'}
          {inflacion.isError &&
            'No se pudo bajar la inflación del INDEC. Se muestran pesos de cada mes; probá más tarde.'}
          {ajuste &&
            `Ajustado por inflación (IPC del INDEC, vía ArgentinaDatos) a pesos de ${formatMonthLabel(base)}.` +
              (ajuste.estimados.length
                ? ` ${ajuste.estimados.map((p) => formatMonthLabel(p)).join(' y ')} todavía no se publicó: se estima con la última inflación.`
                : '')}
        </Texto>
      )}

      {meses.length === 0 ? (
        <Tarjeta>
          <Texto tenue>Todavía no hay meses armados para mostrar.</Texto>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta>
            <Texto variante="subtitulo">Últimos {meses.length} meses</Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {SERIES.map((s) => (
                <View key={s.clave} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View
                    style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: s.color }}
                  />
                  <Texto variante="chico" tenue>
                    {s.nombre}
                  </Texto>
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ height: ALTO, justifyContent: 'space-between', paddingRight: 6 }}>
                <Texto variante="chico" tenue>
                  {compacto.format(maximo)}
                </Texto>
                <Texto variante="chico" tenue>
                  {compacto.format(maximo / 2)}
                </Texto>
                <Texto variante="chico" tenue>
                  0
                </Texto>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
                  {meses.map((m) => {
                    const activo = m.periodo === detalle?.periodo
                    return (
                      <Pressable
                        key={m.periodo}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activo }}
                        accessibilityLabel={`${formatMonthLabel(m.periodo)}: ${SERIES.map((s) => `${s.nombre} ${formatCurrency(m.valores[s.clave])}`).join(', ')}`}
                        onPress={() => setElegido(m.periodo)}
                        style={{
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 4,
                          borderRadius: 6,
                          backgroundColor: activo ? c.borde : 'transparent',
                        }}
                      >
                        <View
                          style={{
                            height: ALTO,
                            flexDirection: 'row',
                            alignItems: 'flex-end',
                            gap: 2,
                          }}
                        >
                          {SERIES.map((s) => (
                            <View
                              key={s.clave}
                              style={{
                                width: 7,
                                height: Math.max(
                                  m.valores[s.clave] > 0 ? 2 : 0,
                                  (m.valores[s.clave] / maximo) * ALTO,
                                ),
                                backgroundColor: s.color,
                                borderTopLeftRadius: 2,
                                borderTopRightRadius: 2,
                              }}
                            />
                          ))}
                        </View>
                        <Texto variante="chico" tenue>
                          {mesCorto(m.periodo)}
                        </Texto>
                      </Pressable>
                    )
                  })}
                </View>
              </ScrollView>
            </View>
            <Texto variante="chico" tenue>
              Tocá un mes para ver el detalle.
            </Texto>
          </Tarjeta>

          {detalle && (
            <Tarjeta>
              <Texto variante="subtitulo">
                {mayusculaInicial(formatMonthLabel(detalle.periodo))}
              </Texto>
              {SERIES.map((s) => (
                <View
                  key={s.clave}
                  style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <Texto tenue>{s.nombre}</Texto>
                  <Texto>{formatCurrency(detalle.valores[s.clave])}</Texto>
                </View>
              ))}
            </Tarjeta>
          )}
        </>
      )}
    </ScrollView>
  )
}
