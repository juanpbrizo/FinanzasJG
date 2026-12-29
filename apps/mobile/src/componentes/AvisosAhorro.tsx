import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import {
  useAportesPendientes,
  useDescartarAporte,
  useFondosPorConvertir,
  useFrascos,
} from '@finanzasjg/core/frascos/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import type { NombreIcono } from '../lib/identidad'
import { useColores } from '../lib/tema'
import { Boton, IconoTile, Tarjeta, Texto } from './ui'

/** Invita a pasar los fondos de ahorro a frascos. */
export function AvisoConvertir() {
  const { data } = useFondosPorConvertir()
  if (!data?.length) return null
  return (
    <AvisoEnlace
      icono="leaf-outline"
      titulo="Pasá tus fondos de ahorro a frascos"
      detalle="Revisá los saldos antes de confirmar"
      onPress={() => router.push('/convertir-ahorro')}
    />
  )
}

/** Recuadro que lleva a otra pantalla. */
export function AvisoEnlace({
  icono,
  titulo,
  detalle,
  onPress,
}: {
  icono: NombreIcono
  titulo: string
  detalle: string
  onPress: () => void
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 18,
        backgroundColor: c.primarioSuave,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <IconoTile tamano={40} identidad={{ icono, color: c.primario, fondo: c.tarjeta }} />
      <View style={{ flex: 1 }}>
        <Texto variante="subtitulo" style={{ fontSize: 15 }}>
          {titulo}
        </Texto>
        <Texto variante="chico" tenue>
          {detalle}
        </Texto>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.primario} />
    </Pressable>
  )
}

/** Aportes automáticos que no se hicieron al armar el mes. */
export function AportesPendientes({ periodo, periodoId }: { periodo: string; periodoId: string }) {
  const c = useColores()
  const { data: pendientes } = useAportesPendientes(periodoId)
  const { data: frascos } = useFrascos()
  const descartar = useDescartarAporte()

  return (pendientes ?? []).map((aporte) => {
    const frasco = frascos?.find((f) => f.id === aporte.frascoId)
    if (!frasco) return null
    return (
      <Tarjeta key={frasco.id} style={{ backgroundColor: c.avisoFondo }}>
        <Texto style={{ color: c.avisoTexto, fontWeight: '600' }}>
          Quedó pendiente guardar {formatEnMoneda(frasco.moneda, aporte.monto)} en {frasco.nombre}.{' '}
          {aporte.motivo === 'sin_cotizacion'
            ? 'Faltaba la cotización del dólar.'
            : 'No alcanzaba la plata al armar el mes.'}
        </Texto>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Boton
              titulo="Guardar"
              compacto
              onPress={() =>
                router.push({
                  pathname: '/frasco/mover',
                  params: { id: frasco.id, monto: String(aporte.monto), periodo },
                })
              }
            />
          </View>
          <View style={{ flex: 1 }}>
            <Boton
              titulo="Este mes no"
              compacto
              secundario
              desactivado={descartar.isPending}
              onPress={() => descartar.mutate(aporte)}
            />
          </View>
        </View>
      </Tarjeta>
    )
  })
}
