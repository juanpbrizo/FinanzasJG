import { ScrollView, View, useColorScheme } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import type { MovimientoDeuda } from '@finanzasjg/core/deudas/api'
import { estadoDeuda } from '@finanzasjg/core/deudas/calcular'
import { useBorrarPagoDeuda, useDeudas, useMovimientosDeuda } from '@finanzasjg/core/deudas/hooks'
import { formatCurrency } from '@finanzasjg/core/formatters'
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

/** Detalle de una deuda: cuánto falta, pagar, corregir el saldo y sus movimientos. */
export default function PantallaDeuda() {
  const c = useColores()
  const oscuro = useColorScheme() === 'dark'
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: deudas, isLoading } = useDeudas()
  const { data: movimientos, isLoading: cargando, error } = useMovimientosDeuda(id)
  const borrar = useBorrarPagoDeuda()
  const avisar = useAviso()

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const deuda = deudas?.find((d) => d.id === id)
  if (!deuda) return <Texto style={{ padding: 16 }}>No se encontró la deuda.</Texto>

  const enMoneda = (monto: number) => formatEnMoneda(deuda.moneda, monto)
  const { porcentaje, detalle, saldada } = estadoDeuda(deuda)
  const falla = borrar.error ?? error

  const deshacer = async (m: MovimientoDeuda) => {
    const ok = await confirmar(
      'Borrar abono',
      `La deuda sube ${enMoneda(-m.monto)} y la plata vuelve a donde estaba.`,
      'Borrar',
    )
    if (!ok) return
    try {
      await borrar.mutateAsync(m.id)
      avisar('Abono borrado')
    } catch {
      // El motivo se muestra arriba de la lista.
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: deuda.nombre }} />
      <TarjetaDestacada>
        <View style={{ gap: 4 }}>
          <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
            Debés
          </Texto>
          <Monto
            texto={enMoneda(deuda.saldo)}
            tamano={34}
            color={c.sobreDestacado}
            colorDecimales={c.sobreDestacadoSuave}
          />
        </View>
        <BarraConsumo porcentaje={porcentaje} nivel="ok" alto={10} pista={c.pistaDestacado} />
        <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
          {detalle}
        </Texto>
      </TarjetaDestacada>
      {!saldada && (
        <Boton
          titulo="Abonar a la deuda"
          icono="checkmark-circle-outline"
          onPress={() => router.push({ pathname: '/deuda/pagar', params: { id: deuda.id } })}
        />
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Corregir saldo"
            variante="suave"
            compacto
            onPress={() => router.push({ pathname: '/deuda/corregir', params: { id: deuda.id } })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Editar"
            icono="create-outline"
            variante="suave"
            compacto
            onPress={() => router.push({ pathname: '/deuda/editar', params: { id: deuda.id } })}
          />
        </View>
      </View>
      <Seccion titulo="Movimientos" />
      {falla && <Texto style={{ color: c.peligro }}>{(falla as Error).message}</Texto>}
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
                  m.monto < 0
                    ? identidadIngreso(oscuro)
                    : { icono: 'arrow-up-outline', color: c.textoSuave, fondo: c.suave }
                }
                titulo={m.titulo}
                detalle={[
                  fechaCercana(m.fecha),
                  m.pesos === null ? null : formatCurrency(m.pesos),
                  m.nota,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                monto={`${m.monto > 0 ? '+' : '−'} ${enMoneda(Math.abs(m.monto))}`}
                colorMonto={m.monto < 0 ? c.okTexto : undefined}
                accessibilityHint={m.sePuedeBorrar ? 'Borrar el abono' : undefined}
                onPress={m.sePuedeBorrar ? () => void deshacer(m) : undefined}
              />
            </View>
          ))
        )}
      </Tarjeta>
      {movimientos?.some((m) => m.sePuedeBorrar) && (
        <Texto variante="chico" tenue style={{ textAlign: 'center' }}>
          Tocá un abono para borrarlo.
        </Texto>
      )}
    </ScrollView>
  )
}
