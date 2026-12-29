import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import {
  desplazarPeriodo,
  formatCurrency,
  formatMonthLabel,
  hoyLocal,
  parseLocalDate,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { useFrascos } from '@finanzasjg/core/frascos/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { cuentasDelMes } from '@finanzasjg/core/presupuesto/cuentasDelMes'
import { fondosEnAlerta } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useFondosMensuales,
  useFondosPlantilla,
  useMutateInicializarPeriodo,
  usePeriodo,
  useResumenPeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { gastosDelMes } from '@finanzasjg/core/tags/tags'
import { useResumenesAPagar } from '@finanzasjg/core/tarjetas/hooks'
import { resumenPendiente } from '@finanzasjg/core/tarjetas/resumenMes'
import { ComparacionMeses, GastoPorDia, RitmoDelMes } from '../../componentes/AnalisisMes'
import { AvisoConvertirDeudas } from '../../componentes/AvisoConvertirDeudas'
import { AportesPendientes, AvisoConvertir } from '../../componentes/AvisosAhorro'
import {
  AportesPendientesInversion,
  AvisoConvertirInversiones,
} from '../../componentes/AvisosInversiones'
import { GastoPorTag } from '../../componentes/GastoPorTag'
import { ListaFondos } from '../../componentes/ListaFondos'
import { MetasAhorro } from '../../componentes/MetasAhorro'
import { CierreMes } from '../../componentes/CierreMes'
import { IngresosDelMes } from '../../componentes/IngresosDelMes'
import { Pendientes } from '../../componentes/Pendientes'
import { ResumenDelMes } from '../../componentes/ResumenDelMes'
import {
  Boton,
  Cargando,
  FilaAccion,
  IconoTile,
  Pantalla,
  Seccion,
  Separador,
  Tarjeta,
  Texto,
  Vacio,
} from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { fechaCorta } from '../../lib/fechas'
import type { NombreIcono } from '../../lib/identidad'
import { sinCentavos } from '../../lib/plata'
import { useColores } from '../../lib/tema'

const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const MS_DIA = 86_400_000

/** Días que faltan para el fin del mes mostrado (solo si es el mes en curso). */
function diasAlCierre(periodo: string): number | null {
  if (periodo !== periodoActual()) return null
  const hoy = parseLocalDate(hoyLocal())
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
  return Math.round((fin.getTime() - hoy.getTime()) / MS_DIA) + 1
}

/** Flecha redonda para pasar de mes. */
function FlechaMes({
  icono,
  etiqueta,
  onPress,
}: {
  icono: NombreIcono
  etiqueta: string
  onPress: () => void
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: c.tarjeta,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icono} size={20} color={c.texto} />
    </Pressable>
  )
}

export default function PantallaMes() {
  const c = useColores()
  const { session } = useAuth()
  const sinFondos = useSinFondos()
  const [periodo, setPeriodo] = useState(periodoActual())
  const { data: periodoData, isLoading, error, refetch, isRefetching } = usePeriodo(periodo)
  const { data: resumen } = useResumenPeriodo(periodoData?.id)
  const { data: fondos, isLoading: cargandoFondos } = useFondosMensuales(periodoData?.id)
  const { data: aPagar } = useResumenesAPagar()
  const { data: plantilla, isLoading: cargandoPlantilla } = useFondosPlantilla()
  const { data: frascos } = useFrascos()
  const inicializar = useMutateInicializarPeriodo()

  // Cuenta nueva: sin plantilla no hay con qué armar el mes.
  const primerUso =
    plantilla?.length === 0 && !fondos?.length && !cargandoFondos && periodo === periodoActual()

  const alertas = sinFondos ? [] : fondosEnAlerta(fondos)
  const cerrado = periodoData?.estado === 'cerrado'
  const hayGastos = gastosDelMes(fondos).length > 0
  const iniciales = (session?.user.email ?? '?').slice(0, 2).toUpperCase()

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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          <FlechaMes icono="chevron-back" etiqueta="Mes anterior" onPress={() => cambiarMes(-1)} />
          <View style={{ alignItems: 'center', flexShrink: 1, minWidth: 128 }}>
            <Texto variante="seccion" numberOfLines={1} style={{ fontSize: 19 }}>
              {mayusculaInicial(formatMonthLabel(periodo)).replace(' de ', ' ')}
            </Texto>
            {periodo !== periodoActual() && (
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => setPeriodo(periodoActual())}
              >
                <Texto variante="chico" style={{ color: c.okTexto, fontWeight: '700' }}>
                  Volver a este mes
                </Texto>
              </Pressable>
            )}
          </View>
          <FlechaMes
            icono="chevron-forward"
            etiqueta="Mes siguiente"
            onPress={() => cambiarMes(1)}
          />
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

      {isLoading || cargandoPlantilla ? (
        <Cargando />
      ) : error ? (
        <Tarjeta>
          <Texto>No se pudo cargar el mes: {(error as Error).message}</Texto>
          <Boton titulo="Reintentar" secundario onPress={() => refetch()} />
        </Tarjeta>
      ) : primerUso ? (
        <Vacio
          icono="sparkles-outline"
          titulo="Armá tu primer mes"
          detalle="Decinos cuánto te entra y te proponemos cómo repartirlo. Son dos pasos."
          accion="Empezar"
          onAccion={() => router.push('/bienvenida')}
        />
      ) : !periodoData ? (
        <Tarjeta>
          <IconoTile
            identidad={{ icono: 'sparkles-outline', color: c.primario, fondo: c.primarioSuave }}
          />
          <Texto variante="subtitulo">Este mes todavía no está armado</Texto>
          <Texto tenue>
            {sinFondos
              ? 'Se cargan tus ingresos fijos, tus tags y lo que se repite, y se arrastra lo que sobró del mes anterior.'
              : 'Se crean los fondos y categorías desde tu plantilla y se arrastra lo que sobró del mes anterior.'}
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

          <ResumenDelMes resumen={resumen} cerrado={cerrado} dias={diasAlCierre(periodo)} />

          {!cerrado && !!frascos?.length && cuentasDelMes(resumen).sinAsignar > 0 && (
            <Boton
              titulo={sinFondos ? 'Guardar en un frasco' : 'Guardar lo que sobra en un frasco'}
              icono="leaf-outline"
              variante="suave"
              compacto
              onPress={() => router.push({ pathname: '/frasco/mover', params: { periodo } })}
            />
          )}
          {!cerrado && <AvisoConvertir />}
          {!cerrado && <AvisoConvertirInversiones />}
          {!cerrado && <AvisoConvertirDeudas />}
          {!cerrado && <AportesPendientes periodo={periodo} periodoId={periodoData.id} />}
          {!cerrado && <AportesPendientesInversion periodo={periodo} periodoId={periodoData.id} />}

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
                  {fechaCorta(proximoVencimiento.vencimiento)}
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
              style={{ backgroundColor: c.avisoFondo, borderRadius: 18, paddingHorizontal: 14 }}
            >
              {alertas.map((a) => {
                const pasado = a.nivel === 'excedido'
                const cubrir = pasado && !cerrado
                return (
                  <Pressable
                    key={a.fondo.id}
                    accessibilityRole="button"
                    accessibilityHint={cubrir ? 'Pasar plata a este fondo' : 'Ver el fondo'}
                    onPress={() =>
                      cubrir
                        ? router.push({
                            pathname: '/transferencia',
                            params: { periodo, destino: a.fondo.id },
                          })
                        : router.push({
                            pathname: '/fondo/[id]',
                            params: { id: a.fondo.id, periodo },
                          })
                    }
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      gap: 10,
                      alignItems: 'center',
                      minHeight: 48,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <Ionicons
                      name={pasado ? 'alert-circle' : 'warning-outline'}
                      size={20}
                      color={pasado ? c.peligro : c.avisoTexto}
                    />
                    <Texto style={{ color: c.avisoTexto, flex: 1, fontWeight: '600' }}>
                      {pasado
                        ? `${a.fondo.nombre}: te pasaste por ${sinCentavos(-a.disponible)}`
                        : `${a.fondo.nombre}: usaste el ${Math.round(a.porcentaje)} %`}
                    </Texto>
                    {cubrir ? (
                      <Texto style={{ color: c.avisoTexto, fontWeight: '800' }}>Cubrir</Texto>
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={c.avisoTexto} />
                    )}
                  </Pressable>
                )
              })}
            </View>
          )}

          {cerrado && (
            <Texto tenue style={{ textAlign: 'center' }}>
              Mes cerrado: solo lectura.
            </Texto>
          )}

          {sinFondos ? (
            <>
              <GastoPorDia periodo={periodo} libre={cuentasDelMes(resumen).sinAsignar} />
              <Seccion
                titulo="Tus gastos"
                enlace={hayGastos ? 'Ver todos' : undefined}
                onEnlace={() => router.push({ pathname: '/tag', params: { periodo } })}
              />
              {cargandoFondos ? (
                <Cargando />
              ) : hayGastos ? (
                <GastoPorTag fondos={fondos} periodo={periodo} titulo="En qué se fue la plata" />
              ) : (
                <Vacio
                  icono="pricetag-outline"
                  titulo="Todavía no hay gastos este mes"
                  detalle="Cargá uno con su tag y acá ves en qué se va la plata."
                />
              )}
            </>
          ) : (
            <>
              <Seccion
                titulo="Fondos"
                enlace={!cerrado && (fondos?.length ?? 0) > 0 ? 'Pasar plata' : undefined}
                onEnlace={() => router.push({ pathname: '/transferencia', params: { periodo } })}
              />
              {cargandoFondos ? (
                <Cargando />
              ) : (
                <ListaFondos fondos={fondos ?? []} periodo={periodo} cerrado={cerrado} />
              )}

              <RitmoDelMes periodo={periodo} fondos={fondos} />
            </>
          )}
          <IngresosDelMes periodo={periodo} periodoId={periodoData.id} cerrado={cerrado} />
          <MetasAhorro />
          {!sinFondos && (
            <GastoPorTag fondos={fondos} periodo={periodo} titulo="Gastos por categoría" />
          )}
          <ComparacionMeses periodo={periodo} por={sinFondos ? 'categoria' : 'fondo'} />

          <Seccion titulo="Más del mes" />
          <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
            <FilaAccion
              icono="receipt-outline"
              titulo="Deudas"
              detalle="Cuánto debés y lo que vas abonando"
              onPress={() => router.push({ pathname: '/cuentas', params: { seccion: 'deudas' } })}
            />
            <Separador />
            <FilaAccion
              icono="repeat-outline"
              titulo="Servicios y suscripciones"
              detalle="Alquiler, luz, Netflix: se descuentan solos"
              onPress={() => router.push('/servicios')}
            />
            <Separador />
            <FilaAccion
              icono="trending-up-outline"
              titulo="Ingresos y salario"
              detalle="Contra la inflación, tus gastos y el dólar"
              onPress={() => router.push('/salario')}
            />
            <Separador />
            <FilaAccion
              icono="bar-chart-outline"
              titulo="Evolución anual"
              detalle="Ingresos, gastos y ahorro mes a mes"
              onPress={() => router.push('/anual')}
            />
            {!cerrado && (
              <>
                <Separador />
                <FilaAccion
                  icono="cloud-upload-outline"
                  titulo="Importar movimientos"
                  detalle="Desde el archivo del banco o la tarjeta"
                  onPress={() => router.push({ pathname: '/importar', params: { periodo } })}
                />
              </>
            )}
          </Tarjeta>
          <CierreMes periodo={periodo} cerrado={cerrado} />
        </ScrollView>
      )}
    </Pantalla>
  )
}
