import { useState } from 'react'
import { View, useColorScheme, type GestureResponderEvent } from 'react-native'
import Svg, { Circle, Line, Path, Text as TextoSvg } from 'react-native-svg'
import { formatCompacto, formatProyectado, type Curva } from '@finanzasjg/core/inversiones/calcular'
import type { Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { FUENTES, useColores } from '../lib/tema'
import { FilaAccion, Separador, Texto } from './ui'

const ALTO = 210
const ARRIBA = 10
const ABAJO = 24
const IZQUIERDA = 74
const DERECHA = 14

type Clave = Curva['clave'] | 'puesto'

function useTrazos(): Record<Clave, { color: string; trazo?: string }> {
  const oscuro = useColorScheme() === 'dark'
  const uno = oscuro ? '#818cf8' : '#6366f1'
  return {
    estimada: { color: uno },
    real: { color: oscuro ? '#10b981' : '#0f9f6e', trazo: '7 4' },
    a: { color: uno },
    b: { color: '#d97706', trazo: '7 4' },
    puesto: { color: oscuro ? '#94a3b8' : '#64748b', trazo: '2 4' },
  }
}

/** El primer número redondo que cubre el máximo, para que el eje se lea fácil. */
function topeRedondo(maximo: number) {
  if (!(maximo > 0)) return 1
  const base = 10 ** Math.floor(Math.log10(maximo))
  return ([1, 2, 4, 6, 8, 10].find((n) => n * base >= maximo) ?? 10) * base
}

const enAnios = (n: number) => (n === 0 ? 'Hoy' : `En ${n} ${n === 1 ? 'año' : 'años'}`)

/**
 * Curvas de interés compuesto, año por año. Tocando o deslizando sobre el
 * gráfico se elige un año; abajo están sus números y la tabla completa.
 */
export function GraficoProyeccion({
  curvas,
  moneda,
  mostrarPuesto = true,
}: {
  curvas: Curva[]
  moneda: Moneda
  mostrarPuesto?: boolean
}) {
  const c = useColores()
  const trazos = useTrazos()
  const [ancho, setAncho] = useState(0)
  const [elegido, setElegido] = useState<number | null>(null)
  const [tabla, setTabla] = useState(false)

  const lineas: { clave: Clave; nombre: string; valores: number[] }[] = [
    ...curvas.map(({ clave, nombre, puntos }) => ({
      clave,
      nombre,
      valores: puntos.map((p) => p.total),
    })),
    ...(mostrarPuesto
      ? [
          {
            clave: 'puesto' as const,
            nombre: 'Lo que ponés',
            valores: curvas[0].puntos.map((p) => p.puesto),
          },
        ]
      : []),
  ]
  const anios = curvas[0].puntos.length - 1
  const anio = Math.min(elegido ?? anios, anios)
  const tope = topeRedondo(Math.max(...lineas.flatMap((l) => l.valores)))
  const x = (n: number) => IZQUIERDA + (n / anios) * (ancho - IZQUIERDA - DERECHA)
  const y = (v: number) => ALTO - ABAJO - (Math.max(0, v) / tope) * (ALTO - ABAJO - ARRIBA)
  const salto = anios <= 5 ? 1 : anios <= 25 ? 5 : 10
  const letra = { fill: c.textoTenue, fontSize: 11, fontFamily: FUENTES.medio }

  const elegir = (e: GestureResponderEvent) => {
    const n = Math.round(
      ((e.nativeEvent.locationX - IZQUIERDA) / (ancho - IZQUIERDA - DERECHA)) * anios,
    )
    setElegido(Math.max(0, Math.min(anios, n)))
  }

  const muestra = (clave: Clave) => (
    <Svg width={22} height={8}>
      <Line
        x1={0}
        y1={4}
        x2={22}
        y2={4}
        stroke={trazos[clave].color}
        strokeWidth={2.5}
        strokeDasharray={trazos[clave].trazo}
      />
    </Svg>
  )

  return (
    <View style={{ gap: 10 }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Gráfico a ${anios} años. ${lineas.map((l) => `${l.nombre}: ${formatProyectado(moneda, l.valores[anios])}`).join('. ')}`}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={elegir}
        onResponderMove={elegir}
        style={{ height: ALTO }}
      >
        {ancho > 0 && (
          <Svg width={ancho} height={ALTO} pointerEvents="none">
            {[0, 0.25, 0.5, 0.75, 1].map((parte) => (
              <Line
                key={parte}
                x1={IZQUIERDA}
                x2={ancho - DERECHA}
                y1={y(tope * parte)}
                y2={y(tope * parte)}
                stroke={c.borde}
                strokeWidth={1}
              />
            ))}
            {[0, 0.5, 1].map((parte) => (
              <TextoSvg
                key={parte}
                {...letra}
                x={IZQUIERDA - 8}
                y={y(tope * parte) + 4}
                textAnchor="end"
              >
                {formatCompacto(moneda, tope * parte)}
              </TextoSvg>
            ))}
            {Array.from({ length: anios + 1 }, (_, n) => n)
              .filter((n) => n % salto === 0)
              .map((n) => (
                <TextoSvg
                  key={n}
                  {...letra}
                  x={x(n)}
                  y={ALTO - 6}
                  textAnchor={n === anios ? 'end' : 'middle'}
                >
                  {n === 0 ? 'Hoy' : `${n} a.`}
                </TextoSvg>
              ))}
            <Line
              x1={x(anio)}
              x2={x(anio)}
              y1={ARRIBA}
              y2={ALTO - ABAJO}
              stroke={c.textoTenue}
              strokeWidth={1}
            />
            {lineas.map((l) => (
              <Path
                key={l.clave}
                d={l.valores.map((v, n) => `${n ? 'L' : 'M'}${x(n)} ${y(v)}`).join('')}
                fill="none"
                stroke={trazos[l.clave].color}
                strokeWidth={2}
                strokeDasharray={trazos[l.clave].trazo}
                strokeLinejoin="round"
              />
            ))}
            {lineas.map((l) => (
              <Circle
                key={l.clave}
                cx={x(anio)}
                cy={y(l.valores[anio])}
                r={4}
                fill={trazos[l.clave].color}
                stroke={c.tarjeta}
                strokeWidth={2}
              />
            ))}
          </Svg>
        )}
      </View>
      <View style={{ gap: 6 }}>
        <Texto variante="subtitulo">{enAnios(anio)}</Texto>
        {lineas.map((l) => (
          <View key={l.clave} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {muestra(l.clave)}
            <Texto variante="chico" tenue style={{ flex: 1 }}>
              {l.nombre}
            </Texto>
            <Texto style={{ fontWeight: '700' }}>{formatProyectado(moneda, l.valores[anio])}</Texto>
          </View>
        ))}
        <Texto variante="chico" tenue>
          Tocá el gráfico para ver otro año.
        </Texto>
      </View>
      <FilaAccion
        icono="list-outline"
        titulo="Los números año por año"
        abierta={tabla}
        onPress={() => setTabla(!tabla)}
      />
      {tabla &&
        curvas[0].puntos.map((p, n) => (
          <View key={p.anio} style={{ gap: 4 }}>
            {n > 0 && <Separador />}
            <Texto variante="chico" style={{ fontWeight: '700' }}>
              {enAnios(p.anio)}
            </Texto>
            {lineas.map((l) => (
              <View
                key={l.clave}
                style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
              >
                <Texto variante="chico" tenue style={{ flexShrink: 1 }}>
                  {l.nombre}
                </Texto>
                <Texto variante="chico">{formatProyectado(moneda, l.valores[n])}</Texto>
              </View>
            ))}
          </View>
        ))}
    </View>
  )
}
