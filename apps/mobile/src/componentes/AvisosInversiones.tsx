import { View } from 'react-native'
import { router } from 'expo-router'
import { useFondosPorConvertir } from '@finanzasjg/core/frascos/hooks'
import {
  useAportesPendientesInversion,
  useDescartarAporteInversion,
  useFondosInversionPorConvertir,
  useInversiones,
} from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useColores } from '../lib/tema'
import { AvisoEnlace } from './AvisosAhorro'
import { Boton, Tarjeta, Texto } from './ui'

/** Invita a pasar los fondos de inversión, después de los de ahorro. */
export function AvisoConvertirInversiones() {
  const { data } = useFondosInversionPorConvertir()
  const { data: deAhorro } = useFondosPorConvertir()
  if (!data?.length || deAhorro?.length !== 0) return null
  return (
    <AvisoEnlace
      icono="trending-up-outline"
      titulo="Pasá tus fondos de inversión a Inversiones"
      detalle="Revisá los saldos y poné la TNA que esperás"
      onPress={() => router.push('/convertir-inversiones')}
    />
  )
}

/** Aportes automáticos que no se hicieron al armar el mes. */
export function AportesPendientesInversion({
  periodo,
  periodoId,
}: {
  periodo: string
  periodoId: string
}) {
  const c = useColores()
  const { data: pendientes } = useAportesPendientesInversion(periodoId)
  const { data: inversiones } = useInversiones()
  const descartar = useDescartarAporteInversion()

  return (pendientes ?? []).map((aporte) => {
    const inversion = inversiones?.find((i) => i.id === aporte.inversionId)
    if (!inversion) return null
    return (
      <Tarjeta key={inversion.id} style={{ backgroundColor: c.avisoFondo }}>
        <Texto style={{ color: c.avisoTexto, fontWeight: '600' }}>
          Quedó pendiente invertir {formatEnMoneda(inversion.moneda, aporte.monto)} en{' '}
          {inversion.nombre}.{' '}
          {aporte.motivo === 'sin_cotizacion'
            ? 'Faltaba la cotización del dólar.'
            : 'No alcanzaba la plata al armar el mes.'}
        </Texto>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Boton
              titulo="Invertir"
              compacto
              onPress={() =>
                router.push({
                  pathname: '/inversion/mover',
                  params: { id: inversion.id, monto: String(aporte.monto), periodo },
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
