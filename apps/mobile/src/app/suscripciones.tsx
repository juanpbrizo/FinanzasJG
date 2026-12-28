import { cotizacionSuscripciones, formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { ScrollView, View, useColorScheme } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { useSuscripciones } from '@finanzasjg/core/suscripciones/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { Boton, Cargando, FilaLista, Separador, Tarjeta, Texto, Vacio } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { FRECUENCIAS } from '../lib/frecuencias'
import { identidadFondo } from '../lib/identidad'
import { useColores } from '../lib/tema'

/** Suscripciones que se cobran solas en la tarjeta (Netflix, Spotify, seguros…). */
export default function PantallaSuscripciones() {
  const c = useColores()
  const oscuro = useColorScheme() === 'dark'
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
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      {suscripciones?.some((s) => s.activa && s.moneda === 'USD') &&
        !cotizacionSuscripciones(cotizaciones) && (
          <Texto style={{ color: c.errorTexto }}>
            Tenés suscripciones en dólares sin cotización cargada: no se cobran hasta que la cargues
            en Ajustes › Cotización del dólar.
          </Texto>
        )}
      {!suscripciones?.length && (
        <Vacio
          icono="repeat-outline"
          titulo="Todavía no cargaste suscripciones"
          detalle="Netflix, Spotify, el seguro… Cargalas una vez y se suman solas al resumen de la tarjeta."
          accion="Nueva suscripción"
          onAccion={() => router.push('/suscripcion')}
        />
      )}
      {!!suscripciones?.length && (
        <>
          <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
            {suscripciones.map((s, i) => (
              <View key={s.id}>
                {i > 0 && <Separador />}
                <FilaLista
                  identidad={identidadFondo(s.nombre, oscuro)}
                  iniciales={s.nombre.slice(0, 2).toUpperCase()}
                  titulo={`${s.nombre}${s.activa ? '' : ' (pausada)'}`}
                  detalle={`${s.categoria_plantilla_id ? '' : 'Sin categoría, no se cobra · '}${etiquetaFrecuencia(
                    s.frecuencia,
                  )} · ${nombreTarjeta(s.tarjeta_id)} · día ${s.dia_vencimiento}`}
                  monto={s.moneda === 'USD' ? formatUsd(Number(s.monto)) : formatCurrency(s.monto)}
                  apagada={!s.activa}
                  accessibilityHint="Editar la suscripción"
                  onPress={() => router.push({ pathname: '/suscripcion', params: { id: s.id } })}
                />
              </View>
            ))}
          </Tarjeta>
          <Boton
            titulo="Nueva suscripción"
            icono="add"
            onPress={() => router.push('/suscripcion')}
          />
        </>
      )}
    </ScrollView>
  )
}
