import { cotizacionSuscripciones, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { Pressable, ScrollView, View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { useSuscripciones } from '@finanzasjg/core/suscripciones/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { Boton, Cargando, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { FRECUENCIAS } from '../lib/frecuencias'
import { useColores } from '../lib/tema'

/** Suscripciones que se cobran solas en la tarjeta (Netflix, Spotify, seguros…). */
export default function PantallaSuscripciones() {
  const c = useColores()
  const { session } = useAuth()
  const { data: suscripciones, isLoading } = useSuscripciones()
  const { data: tarjetas } = useTarjetas()
  const { data: cotizaciones } = useCotizaciones()

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const nombreTarjeta = (id: string) => tarjetas?.find((t) => t.id === id)?.nombre ?? ''
  const etiquetaFrecuencia = (f: string) => FRECUENCIAS.find((x) => x.valor === f)?.etiqueta ?? f

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
    >
      {suscripciones?.some((s) => s.activa && s.moneda === 'USD') &&
        !cotizacionSuscripciones(cotizaciones) && (
          <Texto style={{ color: c.errorTexto }}>
            Tenés suscripciones en dólares sin cotización cargada: no se cobran hasta que la cargues
            en Ajustes › Cotización del dólar.
          </Texto>
        )}
      <Boton titulo="Nueva suscripción" onPress={() => router.push('/suscripcion')} />
      {!suscripciones?.length && <Texto tenue>Todavía no cargaste suscripciones.</Texto>}
      {!!suscripciones?.length && (
        <Tarjeta>
          {suscripciones.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityHint="Editar la suscripción"
              onPress={() => router.push({ pathname: '/suscripcion', params: { id: s.id } })}
              style={({ pressed }) => ({ paddingVertical: 8, gap: 2, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Texto style={{ flex: 1 }} numberOfLines={1}>
                  {s.nombre}
                  {s.activa ? '' : ' (pausada)'}
                </Texto>
                <Texto>
                  {s.moneda === 'USD' ? formatUsd(Number(s.monto)) : formatCurrency(s.monto)}
                </Texto>
              </View>
              <Texto variante="chico" tenue>
                {etiquetaFrecuencia(s.frecuencia)} · {nombreTarjeta(s.tarjeta_id)} · vence el{' '}
                {s.dia_vencimiento}
                {s.categoria_plantilla_id ? '' : ' · sin categoría, no se cobra'}
              </Texto>
            </Pressable>
          ))}
        </Tarjeta>
      )}
    </ScrollView>
  )
}
