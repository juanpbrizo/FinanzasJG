import { View } from 'react-native'
import { useComparacionMeses } from '@finanzasjg/core/analisis/hooks'
import { ritmoDeFondosDeGasto } from '@finanzasjg/core/analisis/ritmo'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { useColores } from '../lib/tema'
import { Tarjeta, Texto } from './ui'

type Fondos = Parameters<typeof ritmoDeFondosDeGasto>[0]

/** A1 y A2: ritmo de gasto del mes y comparacion por fondo con meses anteriores. */
export function AnalisisMes({ periodo, fondos }: { periodo: string; fondos: Fondos }) {
  const c = useColores()
  const { data: comparacion } = useComparacionMeses(periodo)
  const ritmo = ritmoDeFondosDeGasto(fondos, periodo)
  const enCurso = ritmo && ritmo.dia < ritmo.dias
  const hayHistoria = comparacion?.some((f) => f.anteriorTotal > 0 || f.promedio > 0)
  if (!enCurso && !hayHistoria) return null

  const colores = {
    bien: { fondo: c.okFondo, texto: c.okTexto },
    justo: { fondo: c.avisoFondo, texto: c.avisoTexto },
    pasado: { fondo: c.errorFondo, texto: c.errorTexto },
  }

  return (
    <View style={{ gap: 12 }}>
      {enCurso && ritmo && (
        <View
          style={{
            backgroundColor: colores[ritmo.estado].fondo,
            borderRadius: 12,
            padding: 12,
            gap: 4,
          }}
        >
          <Texto style={{ color: colores[ritmo.estado].texto }}>
            Día {ritmo.dia} de {ritmo.dias}: a este ritmo terminás gastando{' '}
            {formatCurrency(ritmo.proyectado)} ({Math.round(ritmo.porcentajeProyectado)} % de lo
            presupuestado para gastos).
          </Texto>
          <Texto variante="chico" style={{ color: colores[ritmo.estado].texto }}>
            Para no pasarte: {formatCurrency(ritmo.porDiaDisponible)} por día.
          </Texto>
        </View>
      )}
      {hayHistoria && (
        <Tarjeta>
          <Texto variante="subtitulo">Contra meses anteriores</Texto>
          <Texto variante="chico" tenue>
            {enCurso
              ? 'Comparado con el mes pasado a esta altura.'
              : 'Comparado con el mes pasado.'}
          </Texto>
          {(comparacion ?? []).map((f) => (
            <View key={f.fondo} style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}>
              <View style={{ flex: 1 }}>
                <Texto>{f.fondo}</Texto>
                <Texto variante="chico" tenue>
                  Promedio 3 meses {formatCurrency(f.promedio)}
                </Texto>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Texto>{formatCurrency(f.actual)}</Texto>
                {f.variacion !== null && (
                  <Texto variante="chico" style={{ color: f.variacion > 0 ? c.peligro : c.ok }}>
                    {f.variacion > 0 ? '+' : ''}
                    {Math.round(f.variacion)} % vs {formatCurrency(f.anteriorAMismaAltura)}
                  </Texto>
                )}
              </View>
            </View>
          ))}
        </Tarjeta>
      )}
    </View>
  )
}
