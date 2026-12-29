import { deudaDelFondo } from '@finanzasjg/core/deudas/calcular'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { detalleMoneda, formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, periodoActual } from '@finanzasjg/core/formatters'
import { estadoFondo } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useActualizarFondoMensual,
  useFondosMensuales,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { useAviso } from '../../componentes/Aviso'
import { CampoMonto, MensajeError } from '../../componentes/Formulario'
import {
  BarraConsumo,
  Boton,
  Cargando,
  FilaAccion,
  IconoTile,
  Monto,
  Seccion,
  Separador,
  Tarjeta,
  Texto,
  colorNivel,
} from '../../componentes/ui'
import { fechaCercana } from '../../lib/fechas'
import { useIdentidadFondo } from '../../lib/identidad'
import { useAuth } from '../../lib/auth'
import { leerMonto, montoParaEditar } from '../../lib/monto'
import { useColores } from '../../lib/tema'

/** Detalle de un fondo: presupuesto editable y gastos por categoria. */
export default function PantallaFondo() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const params = useLocalSearchParams<{ id: string; periodo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)
  const { data: deudas } = useDeudas()
  const actualizar = useActualizarFondoMensual()
  const [presupuesto, setPresupuesto] = useState<string | null>(null)
  const [editandoPresupuesto, setEditandoPresupuesto] = useState(false)
  const avisar = useAviso()
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const fondo = fondos?.find((f) => f.id === params.id)
  if (!fondo)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró el fondo.
      </Texto>
    )

  const e = estadoFondo(fondo)
  // Un fondo ya convertido queda solo para ver los gastos que tuvo.
  // La línea de servicios sigue sola a lo que se cobra.
  const cerrado = periodoData?.estado === 'cerrado' || fondo.convertido || fondo.de_servicios
  const deuda = deudaDelFondo(fondo, deudas)
  // Un fondo de deuda pasado necesita plata; si no, lo que toca es pagarla.
  const pagaDeuda = !!deuda && e.disponible >= 0
  const valorCampo = presupuesto ?? montoParaEditar(fondo.monto_presupuestado)
  const cambioPresupuesto =
    presupuesto !== null && leerMonto(presupuesto) !== Number(fondo.monto_presupuestado)

  const guardarPresupuesto = async () => {
    setError(null)
    const valor = leerMonto(valorCampo || '0')
    if (!Number.isFinite(valor) || valor < 0)
      return setError('El presupuesto no puede ser negativo.')
    try {
      await actualizar.mutateAsync({ fondoId: fondo.id, payload: { monto_presupuestado: valor } })
      setPresupuesto(null)
      setEditandoPresupuesto(false)
      avisar('Presupuesto guardado')
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const id = identidad(fondo.nombre)
  const nivel = colorNivel(c, e.nivel)

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: fondo.nombre }} />
      <View style={{ backgroundColor: id.fondo, borderRadius: 24, padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconoTile identidad={{ ...id, fondo: c.tarjeta }} tamano={48} />
          <View style={{ flex: 1 }}>
            <Texto variante="chico" style={{ color: c.textoSuave, fontWeight: '700' }}>
              {e.disponible < 0 ? 'Te pasaste por' : 'Te quedan'}
            </Texto>
            <Monto
              texto={formatCurrency(Math.abs(e.disponible))}
              tamano={32}
              color={e.disponible < 0 ? c.peligro : c.texto}
            />
          </View>
          <Texto style={{ color: nivel.texto, fontWeight: '800', fontSize: 18 }}>
            {Number.isFinite(e.porcentaje) ? `${Math.round(e.porcentaje)} %` : '—'}
          </Texto>
        </View>
        <BarraConsumo porcentaje={e.porcentaje} nivel={e.nivel} alto={10} pista={c.tarjeta} />
        <Texto variante="chico" style={{ color: c.textoSuave }}>
          Gastaste {formatCurrency(e.gastado)} de {formatCurrency(e.presupuesto)}
        </Texto>
        {deuda && (
          <Texto variante="chico" style={{ color: c.textoSuave }}>
            {deuda.saldo > 0
              ? `De ${deuda.nombre} debés ${formatEnMoneda(deuda.moneda, deuda.saldo)}`
              : 'Deuda saldada'}
          </Texto>
        )}
        {!cerrado && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Boton
                titulo="Gasto"
                icono="add"
                compacto
                onPress={() =>
                  router.push({ pathname: '/gasto', params: { periodo, fondo: fondo.id } })
                }
              />
            </View>
            {pagaDeuda ? (
              deuda.saldo > 0 && (
                <View style={{ flex: 1 }}>
                  <Boton
                    titulo="Pagar deuda"
                    variante="secundario"
                    compacto
                    onPress={() =>
                      router.push({ pathname: '/deuda/pagar', params: { id: deuda.id, periodo } })
                    }
                  />
                </View>
              )
            ) : (
              <View style={{ flex: 1 }}>
                <Boton
                  titulo="Pasar plata"
                  icono="swap-horizontal"
                  variante="secundario"
                  compacto
                  onPress={() =>
                    router.push({
                      pathname: '/transferencia',
                      params: { periodo, destino: fondo.id },
                    })
                  }
                />
              </View>
            )}
          </View>
        )}
      </View>

      {fondo.de_servicios && (
        <Tarjeta style={{ paddingVertical: 4 }}>
          <FilaAccion
            icono="repeat-outline"
            titulo="Ver mis servicios"
            detalle="Se descuentan solos al armar el mes"
            onPress={() => router.push('/servicios')}
          />
        </Tarjeta>
      )}
      {fondo.convertido && (
        <Texto tenue>
          {fondo.tipo === 'inversion'
            ? 'Ahora lo ves en Mi plata › Inversiones.'
            : 'Ahora es un frasco: lo ves en Mi plata › Ahorro.'}
        </Texto>
      )}

      <Tarjeta style={{ paddingVertical: 4 }}>
        {cerrado ? (
          <View style={{ minHeight: 56, justifyContent: 'center' }}>
            <Texto variante="subtitulo" style={{ fontSize: 15 }}>
              Presupuesto del mes: {formatCurrency(e.presupuesto)}
            </Texto>
          </View>
        ) : (
          <FilaAccion
            icono="create-outline"
            titulo="Cambiar el presupuesto"
            detalle={`Este mes: ${formatCurrency(e.presupuesto)}`}
            abierta={editandoPresupuesto}
            onPress={() => {
              setError(null)
              setPresupuesto(null)
              setEditandoPresupuesto((a) => !a)
            }}
          />
        )}
        {editandoPresupuesto && !cerrado && (
          <View style={{ gap: 12, paddingBottom: 12 }}>
            <CampoMonto
              etiqueta="Presupuesto del mes"
              value={valorCampo}
              onChangeText={setPresupuesto}
              autoFocus
            />
            <MensajeError>{error}</MensajeError>
            <Boton
              titulo={actualizar.isPending ? 'Guardando…' : 'Guardar presupuesto'}
              desactivado={actualizar.isPending || !cambioPresupuesto}
              onPress={guardarPresupuesto}
            />
          </View>
        )}
      </Tarjeta>

      <Seccion titulo="Gastos" />
      {(fondo.categorias_mensuales ?? []).map((cat) => {
        const movimientos = [...(cat.movimientos ?? [])].sort((a, b) =>
          b.fecha_transaccion.localeCompare(a.fecha_transaccion),
        )
        const total = movimientos.reduce((s, m) => s + Number(m.monto), 0)
        return (
          <Tarjeta key={cat.id} style={{ gap: 4 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 6,
              }}
            >
              <Texto variante="subtitulo">{cat.nombre}</Texto>
              <Monto texto={formatCurrency(total)} tamano={15} />
            </View>
            {movimientos.length === 0 && (
              <Texto variante="chico" tenue>
                Sin gastos este mes.
              </Texto>
            )}
            {movimientos.map((m, i) => (
              <View key={m.id}>
                {i > 0 && <Separador />}
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Editar o borrar el gasto"
                  onPress={() => router.push({ pathname: '/gasto', params: { periodo, id: m.id } })}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 52,
                    paddingVertical: 8,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Texto numberOfLines={1} style={{ fontWeight: '700' }}>
                      {m.descripcion}
                      {m.numero_cuota ? ` (${m.numero_cuota}/${m.total_cuotas})` : ''}
                    </Texto>
                    <Texto variante="chico" tenue>
                      {fechaCercana(m.fecha_transaccion)}
                      {detalleMoneda(m) ? ` · ${detalleMoneda(m)}` : ''}
                    </Texto>
                  </View>
                  <Monto texto={formatCurrency(m.monto)} tamano={15} />
                </Pressable>
              </View>
            ))}
          </Tarjeta>
        )
      })}
    </ScrollView>
  )
}
