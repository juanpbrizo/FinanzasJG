import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import {
  desplazarPeriodo,
  formatMonthLabel,
  hoyLocal,
  periodoActual,
  toPeriodo,
} from '@finanzasjg/core/formatters'
import {
  DIAS_CORTOS,
  MESES_CORTOS,
  fechaCorta,
  semanasDelMes,
  sumarDias,
  tituloDia,
} from '../lib/fechas'
import type { NombreIcono } from '../lib/identidad'
import { sombraSuave, useColores } from '../lib/tema'
import { Campo, Texto } from './ui'

const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Pastilla de "Hoy", "Ayer" u "Otra fecha". */
function Opcion({
  titulo,
  icono,
  activo,
  desactivado,
  expandido,
  onPress,
}: {
  titulo: string
  icono?: NombreIcono
  activo: boolean
  desactivado?: boolean
  expandido?: boolean
  onPress: () => void
}) {
  const c = useColores()
  const color = activo ? c.sobreSeleccion : c.texto
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: activo, disabled: !!desactivado, expanded: expandido }}
      disabled={desactivado}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingHorizontal: 14,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: activo ? c.seleccion : c.borde,
        backgroundColor: activo ? c.seleccion : c.tarjeta,
        opacity: pressed ? 0.8 : desactivado && !activo ? 0.5 : 1,
      })}
    >
      {icono && <Ionicons name={icono} size={17} color={color} />}
      <Texto style={{ color, fontSize: 14, fontWeight: '700' }}>{titulo}</Texto>
    </Pressable>
  )
}

/** Encabezado con flechas, para pasar de mes o de año. */
function Navegador({
  titulo,
  unidad,
  onMover,
}: {
  titulo: string
  unidad: 'Mes' | 'Año'
  onMover: (paso: number) => void
}) {
  const c = useColores()
  const flecha = (paso: number, icono: NombreIcono, etiqueta: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={() => onMover(paso)}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={icono} size={20} color={c.texto} />
    </Pressable>
  )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {flecha(-1, 'chevron-back', `${unidad} anterior`)}
      <Texto variante="subtitulo">{titulo}</Texto>
      {flecha(1, 'chevron-forward', `${unidad} siguiente`)}
    </View>
  )
}

/** Fecha con atajos (hoy, ayer) y un calendario para el resto. */
export function CampoFecha({
  etiqueta = 'Fecha',
  value,
  onChange,
  desactivado,
}: {
  etiqueta?: string
  /** "2026-12-28" */
  value: string
  onChange: (fecha: string) => void
  desactivado?: boolean
}) {
  const c = useColores()
  const hoy = hoyLocal()
  const ayer = sumarDias(hoy, -1)
  const otra = value !== hoy && value !== ayer
  const [abierto, setAbierto] = useState(false)
  const [mes, setMes] = useState(() => toPeriodo(value || hoy))

  const elegir = (fecha: string) => {
    onChange(fecha)
    setAbierto(false)
  }
  const alternar = () => {
    setMes(toPeriodo(value || hoy))
    setAbierto((a) => !a)
  }

  return (
    <Campo etiqueta={etiqueta}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Opcion
          titulo="Hoy"
          activo={value === hoy}
          desactivado={desactivado}
          onPress={() => elegir(hoy)}
        />
        <Opcion
          titulo="Ayer"
          activo={value === ayer}
          desactivado={desactivado}
          onPress={() => elegir(ayer)}
        />
        <Opcion
          titulo={otra && value ? fechaCorta(value) : 'Otra fecha'}
          icono="calendar-outline"
          activo={otra}
          desactivado={desactivado}
          expandido={abierto}
          onPress={alternar}
        />
      </View>
      {abierto && (
        <View
          style={[
            { backgroundColor: c.tarjeta, borderRadius: 20, padding: 12, marginTop: 4 },
            sombraSuave(c),
          ]}
        >
          <Navegador
            titulo={mayusculaInicial(formatMonthLabel(mes))}
            unidad="Mes"
            onMover={(n) => setMes((m) => desplazarPeriodo(m, n))}
          />
          <View style={{ flexDirection: 'row' }}>
            {DIAS_CORTOS.map((d, i) => (
              <Texto
                key={i}
                variante="etiqueta"
                tenue
                style={{ flex: 1, textAlign: 'center', paddingVertical: 6 }}
              >
                {d}
              </Texto>
            ))}
          </View>
          {semanasDelMes(mes).map((semana, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>
              {semana.map((dia, j) => {
                if (!dia) return <View key={j} style={{ flex: 1, height: 44 }} />
                const elegido = dia === value
                return (
                  <Pressable
                    key={j}
                    accessibilityRole="button"
                    accessibilityLabel={tituloDia(dia)}
                    accessibilityState={{ selected: elegido }}
                    onPress={() => elegir(dia)}
                    style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: elegido ? c.primario : 'transparent',
                        borderWidth: dia === hoy && !elegido ? 1.5 : 0,
                        borderColor: c.primario,
                      }}
                    >
                      <Texto
                        style={{
                          color: elegido ? c.sobrePrimario : c.texto,
                          fontWeight: elegido || dia === hoy ? '800' : '500',
                        }}
                      >
                        {Number(dia.slice(8))}
                      </Texto>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          ))}
        </View>
      )}
    </Campo>
  )
}

/** Mes opcional ("2027-06"), para las metas. Vacío = sin fecha. */
export function CampoMes({
  etiqueta,
  value,
  onChange,
  obligatorio,
}: {
  etiqueta: string
  value: string
  onChange: (mes: string) => void
  /** Sin la opción "Sin fecha". */
  obligatorio?: boolean
}) {
  const c = useColores()
  const [abierto, setAbierto] = useState(false)
  const [anio, setAnio] = useState(() => Number((value || periodoActual()).slice(0, 4)))

  return (
    <Campo etiqueta={etiqueta}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {!obligatorio && (
          <Opcion
            titulo="Sin fecha"
            activo={!value}
            onPress={() => {
              onChange('')
              setAbierto(false)
            }}
          />
        )}
        <Opcion
          titulo={value ? mayusculaInicial(formatMonthLabel(`${value}-01`)) : 'Elegir mes'}
          icono="calendar-outline"
          activo={!!value}
          expandido={abierto}
          onPress={() => setAbierto((a) => !a)}
        />
      </View>
      {abierto && (
        <View
          style={[
            { backgroundColor: c.tarjeta, borderRadius: 20, padding: 12, marginTop: 4 },
            sombraSuave(c),
          ]}
        >
          <Navegador titulo={String(anio)} unidad="Año" onMover={(n) => setAnio((a) => a + n)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {MESES_CORTOS.map((nombre, i) => {
              const mes = `${anio}-${String(i + 1).padStart(2, '0')}`
              const elegido = mes === value
              return (
                <Pressable
                  key={mes}
                  accessibilityRole="button"
                  accessibilityLabel={formatMonthLabel(`${mes}-01`)}
                  accessibilityState={{ selected: elegido }}
                  onPress={() => {
                    onChange(mes)
                    setAbierto(false)
                  }}
                  style={{
                    width: '25%',
                    height: 48,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: elegido ? c.primario : 'transparent',
                  }}
                >
                  <Texto
                    style={{
                      color: elegido ? c.sobrePrimario : c.texto,
                      fontWeight: elegido ? '800' : '600',
                    }}
                  >
                    {mayusculaInicial(nombre)}
                  </Texto>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}
    </Campo>
  )
}
