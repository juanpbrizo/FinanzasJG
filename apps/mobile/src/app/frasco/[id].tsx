import { ScrollView, View, useColorScheme } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal } from '@finanzasjg/core/formatters'
import type { MovimientoFrasco } from '@finanzasjg/core/frascos/api'
import { estadoFrasco } from '@finanzasjg/core/frascos/calcular'
import {
  useBorrarMovimientoFrasco,
  useFrascos,
  useMovimientosFrasco,
} from '@finanzasjg/core/frascos/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../../componentes/Aviso'
import {
  BarraConsumo,
  Boton,
  Cargando,
  FilaLista,
  Monto,
  Seccion,
  Separador,
  Tarjeta,
  TarjetaDestacada,
  Texto,
} from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { confirmar } from '../../lib/confirmar'
import { fechaCercana } from '../../lib/fechas'
import { identidadIngreso } from '../../lib/identidad'
import { useColores } from '../../lib/tema'

/** Detalle de un frasco: cuánto tiene, guardar, sacar y sus movimientos. */
export default function PantallaFrasco() {
  const c = useColores()
  const oscuro = useColorScheme() === 'dark'
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: frascos, isLoading } = useFrascos()
  const { data: movimientos, isLoading: cargando, error } = useMovimientosFrasco(id)
  const borrar = useBorrarMovimientoFrasco()
  const avisar = useAviso()

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const frasco = frascos?.find((f) => f.id === id)
  if (!frasco) return <Texto style={{ padding: 16 }}>No se encontró el frasco.</Texto>

  const enMoneda = (monto: number) => formatEnMoneda(frasco.moneda, monto)
  const { porcentaje, detalle } = estadoFrasco(frasco, hoyLocal())

  const mover = (sentido: 'guardar' | 'sacar') =>
    router.push({ pathname: '/frasco/mover', params: { id: frasco.id, sentido } })

  const deshacer = async (m: MovimientoFrasco) => {
    const ok = await confirmar(
      'Borrar movimiento',
      m.monto > 0
        ? `${enMoneda(m.monto)} vuelven a estar disponibles.`
        : `${enMoneda(-m.monto)} vuelven al frasco.`,
      'Borrar',
    )
    if (!ok) return
    try {
      await borrar.mutateAsync(m.id)
      avisar('Movimiento borrado')
    } catch {
      // El motivo se muestra arriba de la lista.
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: frasco.nombre }} />
      <TarjetaDestacada>
        <View style={{ gap: 4 }}>
          <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
            {frasco.tope === null ? 'Ahorrado' : `Ahorrado de ${enMoneda(frasco.tope)}`}
          </Texto>
          <Monto
            texto={enMoneda(frasco.saldo)}
            tamano={34}
            color={c.sobreDestacado}
            colorDecimales={c.sobreDestacadoSuave}
          />
        </View>
        {porcentaje !== null && (
          <BarraConsumo porcentaje={porcentaje} nivel="ok" alto={10} pista={c.pistaDestacado} />
        )}
        <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
          {detalle}
        </Texto>
        {frasco.aporteAutomatico !== null && frasco.tope !== null && (
          <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
            Se guardan {enMoneda(frasco.aporteAutomatico)} al armar cada mes.
          </Texto>
        )}
      </TarjetaDestacada>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Boton titulo="Guardar" icono="add" compacto onPress={() => mover('guardar')} />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Sacar"
            icono="arrow-up-outline"
            secundario
            compacto
            desactivado={frasco.saldo <= 0}
            onPress={() => mover('sacar')}
          />
        </View>
      </View>
      <Boton
        titulo="Editar el frasco"
        icono="create-outline"
        variante="suave"
        compacto
        onPress={() => router.push({ pathname: '/frasco/editar', params: { id: frasco.id } })}
      />
      <Seccion titulo="Movimientos" />
      {(borrar.error ?? error) && (
        <Texto style={{ color: c.peligro }}>{((borrar.error ?? error) as Error).message}</Texto>
      )}
      <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
        {cargando ? (
          <Cargando />
        ) : !movimientos?.length ? (
          <Texto tenue style={{ paddingVertical: 16, textAlign: 'center' }}>
            Todavía no hay movimientos.
          </Texto>
        ) : (
          movimientos.map((m, i) => (
            <View key={m.id}>
              {i > 0 && <Separador />}
              <FilaLista
                identidad={
                  m.monto > 0
                    ? identidadIngreso(oscuro)
                    : { icono: 'arrow-up-outline', color: c.textoSuave, fondo: c.suave }
                }
                titulo={m.titulo}
                detalle={[fechaCercana(m.fecha), m.nota].filter(Boolean).join(' · ')}
                monto={`${m.monto > 0 ? '+' : '−'} ${enMoneda(Math.abs(m.monto))}`}
                colorMonto={m.monto > 0 ? c.okTexto : undefined}
                accessibilityHint={m.sePuedeBorrar ? 'Borrar el movimiento' : undefined}
                onPress={m.sePuedeBorrar ? () => void deshacer(m) : undefined}
              />
            </View>
          ))
        )}
      </Tarjeta>
      {movimientos?.some((m) => m.sePuedeBorrar) && (
        <Texto variante="chico" tenue style={{ textAlign: 'center' }}>
          Tocá un movimiento para borrarlo.
        </Texto>
      )}
    </ScrollView>
  )
}
