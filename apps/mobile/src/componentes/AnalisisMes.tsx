import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import { useComparacionMeses } from '@finanzasjg/core/analisis/hooks'
import { gastoPorDia, ritmoDeFondosDeGasto } from '@finanzasjg/core/analisis/ritmo'
import { periodoActual } from '@finanzasjg/core/formatters'
import { useIdentidadFondo } from '../lib/identidad'
import { sinCentavos } from '../lib/plata'
import { useColores } from '../lib/tema'
import { FilaLista, IconoTile, Separador, Tarjeta, Texto } from './ui'

type Fondos = Parameters<typeof ritmoDeFondosDeGasto>[0]

/** A1: cuánto se puede gastar por día y cómo termina el mes a este ritmo. */
export function RitmoDelMes({ periodo, fondos }: { periodo: string; fondos: Fondos }) {
  const c = useColores()
  const ritmo = ritmoDeFondosDeGasto(fondos, periodo)
  if (!ritmo || ritmo.dia >= ritmo.dias) return null

  const estado = {
    bien: { titulo: 'Vas bien', color: c.okTexto, fondo: c.okFondo },
    justo: { titulo: 'Vas justo', color: c.avisoTexto, fondo: c.avisoFondo },
    pasado: { titulo: 'Vas a pasarte', color: c.errorTexto, fondo: c.errorFondo },
  }[ritmo.estado]

  return (
    <Tarjeta style={{ flexDirection: 'row', gap: 12 }}>
      <IconoTile
        identidad={{ icono: 'speedometer-outline', color: estado.color, fondo: estado.fondo }}
      />
      <View style={{ flex: 1, gap: 3 }}>
        <Texto variante="subtitulo">
          <Texto variante="subtitulo" style={{ color: estado.color }}>
            {estado.titulo}:
          </Texto>{' '}
          {ritmo.porDiaDisponible > 0
            ? `podés gastar ${sinCentavos(ritmo.porDiaDisponible)} por día`
            : 'ya no queda para gastar'}
        </Texto>
        <Texto variante="chico" tenue>
          Día {ritmo.dia} de {ritmo.dias}. A este ritmo terminás el mes con{' '}
          {sinCentavos(ritmo.proyectado)} gastados ({Math.round(ritmo.porcentajeProyectado)} % de lo
          previsto).
        </Texto>
      </View>
    </Tarjeta>
  )
}

/** Sin fondos: cuánto se puede gastar por día con la plata que queda. */
export function GastoPorDia({ periodo, libre }: { periodo: string; libre: number }) {
  const c = useColores()
  const ritmo = gastoPorDia(libre, periodo)
  if (!ritmo || ritmo.diasRestantes <= 1) return null
  const queda = ritmo.porDia > 0
  return (
    <Tarjeta style={{ flexDirection: 'row', gap: 12 }}>
      <IconoTile
        identidad={{
          icono: 'speedometer-outline',
          color: queda ? c.okTexto : c.errorTexto,
          fondo: queda ? c.okFondo : c.errorFondo,
        }}
      />
      <View style={{ flex: 1, gap: 3 }}>
        <Texto variante="subtitulo">
          {queda ? `Podés gastar ${sinCentavos(ritmo.porDia)} por día` : 'Ya no queda para gastar'}
        </Texto>
        <Texto variante="chico" tenue>
          Quedan {ritmo.diasRestantes} días de este mes.
        </Texto>
      </View>
    </Tarjeta>
  )
}

/** A2: gasto de cada fondo (o tag, sin fondos) comparado con los meses anteriores. */
export function ComparacionMeses({
  periodo,
  por,
}: {
  periodo: string
  por?: 'fondo' | 'categoria'
}) {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { data: comparacion } = useComparacionMeses(periodo, por)
  if (!comparacion?.some((f) => f.anteriorTotal > 0 || f.promedio > 0)) return null

  return (
    <Tarjeta style={{ gap: 0 }}>
      <Texto variante="subtitulo">Contra meses anteriores</Texto>
      <Texto variante="chico" tenue style={{ paddingBottom: 6 }}>
        {periodo === periodoActual()
          ? 'Comparado con el mes pasado a esta altura.'
          : 'Comparado con el mes pasado.'}
      </Texto>
      {comparacion.map((f, i) => (
        <View key={f.fondo}>
          {i > 0 && <Separador />}
          <FilaLista
            identidad={identidad(f.fondo)}
            titulo={f.fondo}
            detalle={`Promedio ${sinCentavos(f.promedio)}`}
            derecha={
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Texto style={{ fontWeight: '800' }}>{sinCentavos(f.actual)}</Texto>
                {f.variacion !== null && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    {Math.round(f.variacion) !== 0 && (
                      <Ionicons
                        name={f.variacion > 0 ? 'arrow-up' : 'arrow-down'}
                        size={12}
                        color={f.variacion > 0 ? c.peligro : c.okTexto}
                      />
                    )}
                    <Texto
                      variante="chico"
                      style={{ color: f.variacion > 0 ? c.peligro : c.okTexto, fontWeight: '700' }}
                    >
                      {Math.abs(Math.round(f.variacion))} %
                    </Texto>
                  </View>
                )}
              </View>
            }
          />
        </View>
      ))}
    </Tarjeta>
  )
}
