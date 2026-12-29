import { ScrollView, View, useColorScheme } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import {
  cotizacionSuscripciones,
  formatEnMoneda,
  suscripcionEnPesos,
} from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import {
  cotizacionServicios,
  montoVigente,
  proximoCambio,
  suscripcionPorMes,
  totalServicios,
} from '@finanzasjg/core/servicios/calcular'
import { useServicios } from '@finanzasjg/core/servicios/hooks'
import { useSuscripciones } from '@finanzasjg/core/suscripciones/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import {
  Boton,
  Cargando,
  FilaLista,
  Monto,
  Separador,
  Tarjeta,
  Texto,
  Vacio,
} from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { FRECUENCIAS } from '../lib/frecuencias'
import { identidadFondo } from '../lib/identidad'
import { MEDIOS_PAGO } from '../lib/medios'
import { useColores } from '../lib/tema'

/** Todo lo que se descuenta solo cada mes: servicios fijos y suscripciones de tarjeta. */
export default function PantallaServicios() {
  const c = useColores()
  const oscuro = useColorScheme() === 'dark'
  const { session } = useAuth()
  const { data: servicios, isLoading: cargandoServicios, error, refetch } = useServicios()
  const { data: suscripciones, isLoading: cargandoSuscripciones } = useSuscripciones()
  const { data: tarjetas } = useTarjetas()
  const { data: cotizaciones } = useCotizaciones()

  if (!session) return <Redirect href="/login" />
  if (cargandoServicios || cargandoSuscripciones) return <Cargando />

  const periodo = periodoActual()
  const dolarServicios = cotizacionServicios(cotizaciones)
  const dolarSuscripciones = cotizacionSuscripciones(cotizaciones)
  const activas = (suscripciones ?? []).filter((s) => s.activa)
  const total =
    totalServicios(servicios ?? [], periodo, dolarServicios) +
    activas.reduce(
      (suma, s) =>
        suma + suscripcionPorMes(suscripcionEnPesos(s, dolarSuscripciones) ?? 0, s.frecuencia),
      0,
    )
  const faltaCotizacion =
    (!dolarSuscripciones && activas.some((s) => s.moneda === 'USD')) ||
    (!dolarServicios &&
      (servicios ?? []).some((s) => s.activo && montoVigente(s, periodo)?.moneda === 'USD'))

  const filas = [
    ...(servicios ?? []).map((s) => {
      const vigente = montoVigente(s, periodo)
      const cambio = proximoCambio(s, periodo)
      const m = vigente ?? cambio
      return {
        id: s.id,
        nombre: s.nombre,
        activo: s.activo,
        detalle: [
          MEDIOS_PAGO.find((x) => x.valor === s.medioPago)?.etiqueta,
          `día ${s.dia}`,
          !vigente && cambio && `desde ${formatMonthLabel(cambio.desde)}`,
          vigente && cambio && `cambia en ${formatMonthLabel(cambio.desde)}`,
        ],
        monto: m ? formatEnMoneda(m.moneda, m.monto) : '',
        abrir: () => router.push({ pathname: '/servicio', params: { id: s.id } }),
      }
    }),
    ...(suscripciones ?? []).map((s) => ({
      id: s.id,
      nombre: s.nombre,
      activo: s.activa,
      detalle: [
        !s.categoria_plantilla_id && 'Sin categoría, no se cobra',
        tarjetas?.find((t) => t.id === s.tarjeta_id)?.nombre ?? 'Tarjeta',
        s.frecuencia !== 'MENSUAL' &&
          FRECUENCIAS.find((f) => f.valor === s.frecuencia)?.etiqueta.toLowerCase(),
        `día ${s.dia_vencimiento}`,
      ],
      monto: formatEnMoneda(s.moneda, Number(s.monto)),
      abrir: () => router.push({ pathname: '/suscripcion', params: { id: s.id } }),
    })),
  ].sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, 'es'))

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      {error && (
        <Tarjeta>
          <Texto>No se pudieron cargar los servicios: {(error as Error).message}</Texto>
          <Boton titulo="Reintentar" secundario onPress={() => refetch()} />
        </Tarjeta>
      )}
      {faltaCotizacion && (
        <Texto style={{ color: c.errorTexto }}>
          Hay servicios en dólares y no hay cotización cargada: no se descuentan hasta que la
          cargues en Ajustes › Cotización del dólar.
        </Texto>
      )}
      {filas.length === 0 && !error && (
        <Vacio
          icono="repeat-outline"
          titulo="Todavía no cargaste servicios"
          detalle="El alquiler, la luz, Netflix… Cargalos una vez y se descuentan solos al armar cada mes."
          accion="Nuevo servicio"
          onAccion={() => router.push('/servicio')}
        />
      )}
      {filas.length > 0 && (
        <>
          <Tarjeta style={{ gap: 4 }}>
            <Texto variante="chico" tenue style={{ fontWeight: '700' }}>
              Total por mes
            </Texto>
            <Monto texto={formatCurrency(total)} tamano={28} />
            {activas.some((s) => s.frecuencia !== 'MENSUAL') && (
              <Texto variante="chico" tenue>
                Lo que no se cobra todos los meses cuenta solo su parte mensual.
              </Texto>
            )}
          </Tarjeta>
          <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
            {filas.map((f, i) => (
              <View key={f.id}>
                {i > 0 && <Separador />}
                <FilaLista
                  identidad={identidadFondo(f.nombre, oscuro)}
                  iniciales={f.nombre.slice(0, 2).toUpperCase()}
                  titulo={`${f.nombre}${f.activo ? '' : ' (en pausa)'}`}
                  detalle={f.detalle.filter(Boolean).join(' · ')}
                  lineasDetalle={2}
                  monto={f.monto}
                  apagada={!f.activo}
                  accessibilityHint="Editar"
                  onPress={f.abrir}
                />
              </View>
            ))}
          </Tarjeta>
          <Boton titulo="Nuevo servicio" icono="add" onPress={() => router.push('/servicio')} />
        </>
      )}
    </ScrollView>
  )
}
