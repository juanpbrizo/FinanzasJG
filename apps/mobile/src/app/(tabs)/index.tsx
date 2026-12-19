import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import {
  desplazarPeriodo,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  hoyLocal,
  parseLocalDate,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { estadoFondo, fondosEnAlerta } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useFondosMensuales,
  useMutateInicializarPeriodo,
  usePeriodo,
  useResumenPeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { useResumenesAPagar } from '@finanzasjg/core/tarjetas/hooks'
import { resumenPendiente } from '@finanzasjg/core/tarjetas/resumenMes'
import { AnalisisMes } from '../../componentes/AnalisisMes'
import { MetasAhorro } from '../../componentes/MetasAhorro'
import { CierreMes } from '../../componentes/CierreMes'
import { IngresosDelMes } from '../../componentes/IngresosDelMes'
import { Pendientes } from '../../componentes/Pendientes'
import {
  BarraConsumo,
  Boton,
  Cargando,
  IconoTile,
  Monto,
  Pantalla,
  Seccion,
  Tarjeta,
  TarjetaDestacada,
  Texto,
  colorNivel,
} from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { useIdentidadFondo } from '../../lib/identidad'
import { fuente, sombraSuave, useColores } from '../../lib/tema'

const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const MS_DIA = 86_400_000

/** Días que faltan para el fin del mes mostrado (solo si es el mes en curso). */
function diasAlCierre(periodo: string): number | null {
  if (periodo !== periodoActual()) return null
  const hoy = parseLocalDate(hoyLocal())
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
  return Math.round((fin.getTime() - hoy.getTime()) / MS_DIA) + 1
}

function Dato({ etiqueta, valor, color }: { etiqueta: string; valor: number; color?: string }) {
  const c = useColores()
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Texto variante="etiqueta" style={{ color: c.sobreDestacadoSuave }}>
        {etiqueta}
      </Texto>
      <Texto
        numberOfLines={1}
        style={{ color: color ?? c.sobreDestacado, fontWeight: '800', fontSize: 15 }}
      >
        {formatCurrency(valor).replace(/,\d\d$/, '')}
      </Texto>
    </View>
  )
}

/** Acceso rápido en forma de cuadradito con ícono. */
function Atajo({
  icono,
  titulo,
  onPress,
}: {
  icono: keyof typeof Ionicons.glyphMap
  titulo: string
  onPress: () => void
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          backgroundColor: c.tarjeta,
          borderRadius: 18,
          paddingVertical: 14,
          alignItems: 'center',
          gap: 6,
          opacity: pressed ? 0.7 : 1,
        },
        sombraSuave(c),
      ]}
    >
      <Ionicons name={icono} size={22} color={c.primario} />
      <Texto variante="etiqueta" style={{ textAlign: 'center' }}>
        {titulo}
      </Texto>
    </Pressable>
  )
}

export default function PantallaMes() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { session } = useAuth()
  const [periodo, setPeriodo] = useState(periodoActual())
  const { data: periodoData, isLoading, error, refetch, isRefetching } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos, isLoading: cargandoFondos } = useFondosMensuales(periodoData?.id)
  const { data: aPagar } = useResumenesAPagar()
  const inicializar = useMutateInicializarPeriodo()

  const alertas = fondosEnAlerta(fondos)
  const cerrado = periodoData?.estado === 'cerrado'
  const iniciales = (session?.user.email ?? '?').slice(0, 2).toUpperCase()

  const presupuestado = Number(resumen?.total_presupuestado ?? 0)
  const gastado = Number(resumen?.total_gastado ?? 0)
  const quedan = presupuestado - gastado
  const pctGastado = presupuestado > 0 ? (gastado / presupuestado) * 100 : 0
  const dias = diasAlCierre(periodo)

  // El resumen de tarjeta sin pagar que vence primero.
  const proximoVencimiento = (aPagar ?? [])
    .map((r) => resumenPendiente(r))
    .filter((r): r is NonNullable<typeof r> => !!r && r.total > 0)
    .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento))[0]

  const cambiarMes = (meses: number) => setPeriodo((p) => desplazarPeriodo(p, meses))

  return (
    <Pantalla>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 8,
          paddingBottom: 12,
        }}
      >
        <View style={{ flexShrink: 1 }}>
          <Texto variante="chico" tenue style={{ fontWeight: '600' }}>
            Tu mes
          </Texto>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              onPress={() => cambiarMes(-1)}
              style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="chevron-back" size={22} color={c.texto} />
            </Pressable>
            <Texto variante="seccion" numberOfLines={1} style={{ fontSize: 21, flexShrink: 1 }}>
              {mayusculaInicial(formatMonthLabel(periodo)).replace(' de ', ' ')}
            </Texto>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              onPress={() => cambiarMes(1)}
              style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="chevron-forward" size={22} color={c.texto} />
            </Pressable>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ajustes"
          onPress={() => router.push('/ajustes')}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: c.seleccion,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Texto style={{ color: c.sobreSeleccion, fontWeight: '800', fontSize: 14 }}>
            {iniciales}
          </Texto>
        </Pressable>
      </View>

      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Tarjeta>
          <Texto>No se pudo cargar el mes: {(error as Error).message}</Texto>
          <Boton titulo="Reintentar" secundario onPress={() => refetch()} />
        </Tarjeta>
      ) : !periodoData ? (
        <Tarjeta>
          <IconoTile
            identidad={{ icono: 'sparkles-outline', color: c.primario, fondo: c.primarioSuave }}
          />
          <Texto variante="subtitulo">Este mes todavía no está armado</Texto>
          <Texto tenue>
            Se crean los fondos y categorías desde tu plantilla y se arrastra lo que sobró del mes
            anterior.
          </Texto>
          <Boton
            titulo={inicializar.isPending ? 'Armando…' : 'Armar el mes'}
            desactivado={inicializar.isPending}
            onPress={() => inicializar.mutate(periodo)}
          />
          {inicializar.error && (
            <Texto style={{ color: c.peligro }}>{(inicializar.error as Error).message}</Texto>
          )}
        </Tarjeta>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
        >
          <Pendientes />

          <TarjetaDestacada>
            <View style={{ gap: 4 }}>
              <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
                {cerrado
                  ? 'Mes cerrado · te sobró'
                  : quedan < 0
                    ? 'Te pasaste del presupuesto'
                    : 'Te quedan para gastar'}
              </Texto>
              <Monto
                texto={formatCurrency(Math.abs(quedan))}
                tamano={38}
                color={c.sobreDestacado}
                colorDecimales={c.sobreDestacadoSuave}
              />
              <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
                de {formatCurrency(presupuestado).replace(/,\d\d$/, '')} presupuestados
                {dias !== null && !cerrado
                  ? ` · ${dias} ${dias === 1 ? 'día' : 'días'} al cierre`
                  : ''}
              </Texto>
            </View>
            <BarraConsumo
              porcentaje={pctGastado}
              nivel={pctGastado > 100 ? 'excedido' : pctGastado >= 80 ? 'alerta' : 'ok'}
              alto={10}
              pista={c.pistaDestacado}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Dato etiqueta="Ingresos" valor={Number(resumen?.total_ingresos ?? 0)} />
              <Dato etiqueta="Gastado" valor={gastado} />
              <Dato
                etiqueta="Sin asignar"
                valor={Number(resumen?.dinero_sin_asignar ?? 0)}
                color={c.acentoDestacado}
              />
            </View>
          </TarjetaDestacada>

          {proximoVencimiento && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/tarjetas')}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 12,
                borderRadius: 18,
                backgroundColor: c.avisoFondo,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <IconoTile
                tamano={40}
                identidad={{ icono: 'card-outline', color: c.avisoTexto, fondo: c.avisoIcono }}
              />
              <View style={{ flex: 1 }}>
                <Texto variante="subtitulo" style={{ fontSize: 15 }} numberOfLines={1}>
                  {proximoVencimiento.tarjeta.nombre} vence el{' '}
                  {formatDate(proximoVencimiento.vencimiento)}
                </Texto>
                <Texto variante="chico" style={{ color: c.avisoTexto, fontWeight: '700' }}>
                  {formatCurrency(proximoVencimiento.total)} a pagar
                </Texto>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.avisoTexto} />
            </Pressable>
          )}

          {alertas.length > 0 && (
            <View
              accessibilityRole="alert"
              style={{ backgroundColor: c.avisoFondo, borderRadius: 18, padding: 14, gap: 6 }}
            >
              {alertas.map((a) => (
                <View
                  key={a.fondo.id}
                  style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}
                >
                  <Ionicons
                    name={a.nivel === 'excedido' ? 'alert-circle' : 'warning-outline'}
                    size={18}
                    color={a.nivel === 'excedido' ? c.peligro : c.avisoTexto}
                  />
                  <Texto style={{ color: c.avisoTexto, flex: 1, fontWeight: '600' }}>
                    {a.nivel === 'excedido'
                      ? `${a.fondo.nombre}: te pasaste por ${formatCurrency(-a.disponible)}`
                      : `${a.fondo.nombre}: usaste el ${Math.round(a.porcentaje)} %`}
                  </Texto>
                </View>
              ))}
            </View>
          )}

          {cerrado && (
            <Texto tenue style={{ textAlign: 'center' }}>
              Mes cerrado: solo lectura.
            </Texto>
          )}

          <Seccion
            titulo="Fondos"
            enlace={!cerrado && (fondos?.length ?? 0) > 1 ? 'Mover plata' : undefined}
            onEnlace={() => router.push({ pathname: '/transferencia', params: { periodo } })}
          />
          {cargandoFondos ? (
            <Cargando />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {(fondos ?? []).map((fondo) => {
                const e = estadoFondo(fondo)
                const id = identidad(fondo.nombre)
                const nivel = colorNivel(c, e.nivel)
                return (
                  <Pressable
                    key={fondo.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${fondo.nombre}, quedan ${formatCurrency(e.disponible)}`}
                    accessibilityHint="Ver los gastos del fondo"
                    onPress={() =>
                      router.push({ pathname: '/fondo/[id]', params: { id: fondo.id, periodo } })
                    }
                    style={({ pressed }) => [
                      {
                        flexBasis: '46%',
                        flexGrow: 1,
                        backgroundColor: c.tarjeta,
                        borderRadius: 20,
                        padding: 14,
                        gap: 10,
                        opacity: pressed ? 0.7 : 1,
                      },
                      sombraSuave(c),
                    ]}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <IconoTile identidad={id} tamano={36} />
                      <Texto style={[{ fontSize: 13, color: nivel.texto }, fuente('700')]}>
                        {Number.isFinite(e.porcentaje) ? `${Math.round(e.porcentaje)} %` : '—'}
                      </Texto>
                    </View>
                    <View style={{ gap: 1 }}>
                      <Texto variante="subtitulo" numberOfLines={1} style={{ fontSize: 15 }}>
                        {fondo.nombre}
                      </Texto>
                      <Texto
                        variante="chico"
                        numberOfLines={1}
                        style={{ color: e.disponible < 0 ? c.peligro : c.textoTenue }}
                      >
                        {e.disponible < 0 ? 'Te pasaste ' : 'Quedan '}
                        {formatCurrency(Math.abs(e.disponible)).replace(/,\d\d$/, '')}
                      </Texto>
                    </View>
                    <BarraConsumo porcentaje={e.porcentaje} nivel={e.nivel} alto={6} />
                  </Pressable>
                )
              })}
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!cerrado && (
              <Atajo
                icono="cloud-upload-outline"
                titulo="Importar"
                onPress={() => router.push({ pathname: '/importar', params: { periodo } })}
              />
            )}
            <Atajo
              icono="bar-chart-outline"
              titulo="Evolución anual"
              onPress={() => router.push('/anual')}
            />
            <Atajo
              icono="repeat-outline"
              titulo="Suscripciones"
              onPress={() => router.push('/suscripciones')}
            />
          </View>

          <IngresosDelMes periodo={periodo} periodoId={periodoData.id} cerrado={cerrado} />
          <AnalisisMes periodo={periodo} fondos={fondos} />
          <MetasAhorro />
          <CierreMes periodo={periodo} cerrado={cerrado} />
        </ScrollView>
      )}
    </Pantalla>
  )
}
