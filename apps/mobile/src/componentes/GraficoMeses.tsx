import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatMonthLabel } from '@finanzasjg/core/formatters'
import { escala } from '@finanzasjg/core/ingresos/evolucion'
import { useColores } from '../lib/tema'
import { Texto } from './ui'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** '2026-11-01' -> 'nov 26' */
const mesCorto = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(2, 4)}`

const ALTO = 170
const ANCHO_EJE = 58
const ANCHO_ETIQUETA = 52

export interface SerieMeses {
  nombre: string
  color: string
  /** Un valor por mes; null deja el hueco y une los vecinos. */
  valores: (number | null)[]
}

/**
 * Gráfico por mes (líneas o barras) dibujado con vistas, sin librerías nativas.
 * Al tocar un mes se ven sus valores; arranca mostrando el último.
 */
export function GraficoMeses({
  titulo,
  periodos,
  series,
  formato,
  formatoEje,
  barras,
}: {
  titulo: string
  periodos: string[]
  series: SerieMeses[]
  formato: (n: number) => string
  formatoEje: (n: number) => string
  barras?: boolean
}) {
  const c = useColores()
  const [ancho, setAncho] = useState(0)
  const [tocado, setTocado] = useState<string | null>(null)

  const cantidad = periodos.length
  const indiceTocado = tocado ? periodos.indexOf(tocado) : -1
  const elegido = indiceTocado >= 0 ? indiceTocado : cantidad - 1
  const numeros = series.flatMap((s) => s.valores).filter((v): v is number => v !== null)
  const marcas = escala(barras ? [0, ...numeros] : numeros)
  const min = marcas[0]
  const max = marcas[marcas.length - 1]
  const columna = cantidad ? ancho / cantidad : 0
  const x = (i: number) => (i + 0.5) * columna
  const y = (v: number) => ALTO - ((v - min) / (max - min)) * ALTO
  // Cada cuántos meses entra una etiqueta, contando desde el último.
  const salto = columna ? Math.max(1, Math.ceil(ANCHO_ETIQUETA / columna)) : 1

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 4 }}>
        <Texto variante="chico" tenue>
          {formatMonthLabel(periodos[elegido])}
        </Texto>
        {series.map((s) => {
          const valor = s.valores[elegido]
          return (
            <View key={s.nombre} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: s.color }} />
              <Texto variante="chico" style={{ flex: 1 }}>
                {s.nombre}
              </Texto>
              <Texto style={{ fontWeight: '700' }}>
                {valor === null ? 'Sin dato' : formato(valor)}
              </Texto>
            </View>
          )
        })}
      </View>
      <View style={{ flexDirection: 'row', paddingTop: 8 }}>
        <View style={{ width: ANCHO_EJE, height: ALTO }}>
          {marcas.map((m) => (
            <Texto
              key={m}
              variante="chico"
              tenue
              numberOfLines={1}
              style={{ position: 'absolute', top: y(m) - 9, fontSize: 11 }}
            >
              {formatoEje(m)}
            </Texto>
          ))}
        </View>
        <View
          accessibilityLabel={titulo}
          onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
          style={{ flex: 1, height: ALTO + 24 }}
        >
          {marcas.map((m) => (
            <View
              key={m}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: y(m),
                height: 1,
                backgroundColor: c.borde,
              }}
            />
          ))}
          {ancho > 0 && (
            <>
              <View
                style={{
                  position: 'absolute',
                  left: barras ? elegido * columna : x(elegido) - 0.5,
                  width: barras ? columna : 1,
                  height: ALTO,
                  backgroundColor: barras ? c.suave : c.textoTenue,
                }}
              />
              {series.map((s) =>
                barras ? (
                  s.valores.map((v, i) =>
                    v ? (
                      <View
                        key={`${s.nombre}-${i}`}
                        style={{
                          position: 'absolute',
                          left: x(i) - Math.min(20, columna * 0.6) / 2,
                          width: Math.min(20, columna * 0.6),
                          top: y(v),
                          height: ALTO - y(v),
                          backgroundColor: s.color,
                          borderTopLeftRadius: 4,
                          borderTopRightRadius: 4,
                        }}
                      />
                    ) : null,
                  )
                ) : (
                  <Linea
                    key={s.nombre}
                    color={s.color}
                    borde={c.tarjeta}
                    elegido={elegido}
                    puntos={s.valores.map((v, i) => (v === null ? null : { x: x(i), y: y(v) }))}
                  />
                ),
              )}
              {periodos.map((p, i) => (
                <Pressable
                  key={p}
                  accessibilityRole="button"
                  accessibilityState={{ selected: i === elegido }}
                  accessibilityLabel={`${formatMonthLabel(p)}: ${series
                    .map((s) => {
                      const v = s.valores[i]
                      return `${s.nombre} ${v === null ? 'sin dato' : formato(v)}`
                    })
                    .join(', ')}`}
                  onPress={() => setTocado(p)}
                  style={{
                    position: 'absolute',
                    left: i * columna,
                    width: columna,
                    height: ALTO + 24,
                  }}
                />
              ))}
              {periodos.map((p, i) =>
                (cantidad - 1 - i) % salto === 0 ? (
                  <Texto
                    key={p}
                    variante="chico"
                    tenue
                    numberOfLines={1}
                    style={{
                      position: 'absolute',
                      top: ALTO + 6,
                      left: Math.min(
                        Math.max(x(i) - ANCHO_ETIQUETA / 2, 0),
                        Math.max(ancho - ANCHO_ETIQUETA, 0),
                      ),
                      width: ANCHO_ETIQUETA,
                      textAlign: 'center',
                      fontSize: 11,
                      pointerEvents: 'none',
                    }}
                  >
                    {mesCorto(p)}
                  </Texto>
                ) : null,
              )}
            </>
          )}
        </View>
      </View>
    </View>
  )
}

/** Une los puntos con tramos rectos: cada tramo es una vista girada sobre su centro. */
function Linea({
  puntos,
  color,
  borde,
  elegido,
}: {
  puntos: ({ x: number; y: number } | null)[]
  color: string
  borde: string
  elegido: number
}) {
  const visibles = puntos.filter((p) => p !== null)
  const marcado = puntos[elegido]
  return (
    <>
      {visibles.slice(1).map((b, i) => {
        const a = visibles[i]
        const largo = Math.hypot(b.x - a.x, b.y - a.y) + 1
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: (a.x + b.x) / 2 - largo / 2,
              top: (a.y + b.y) / 2 - 1,
              width: largo,
              height: 2,
              borderRadius: 1,
              backgroundColor: color,
              transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
            }}
          />
        )
      })}
      {marcado && (
        <View
          style={{
            position: 'absolute',
            left: marcado.x - 6,
            top: marcado.y - 6,
            width: 12,
            height: 12,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: borde,
            backgroundColor: color,
          }}
        />
      )}
    </>
  )
}
