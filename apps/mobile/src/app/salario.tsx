import { useState, type ReactNode } from 'react'
import { ScrollView, useColorScheme, View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { DOLARES_SALARIO, type DolarSalario } from '@finanzasjg/core/ingresos/dolarMensual'
import { formatCambio, formatPorcentaje, fraseResultado } from '@finanzasjg/core/ingresos/evolucion'
import { useEvolucionIngresos } from '@finanzasjg/core/ingresos/hooks'
import { formatUsd, NOMBRE_COTIZACION } from '@finanzasjg/core/moneda/cotizaciones'
import { GraficoMeses } from '../componentes/GraficoMeses'
import { Segmentado } from '../componentes/Segmentado'
import { Cargando, FilaAccion, Separador, Tarjeta, Texto, Vacio } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { useColores } from '../lib/tema'

const RANGOS = [
  { valor: '12', etiqueta: '12 meses' },
  { valor: '24', etiqueta: '24 meses' },
  { valor: 'todo', etiqueta: 'Todo' },
]
/** Un color fijo por dato, distinguibles también con daltonismo. */
const COLORES = {
  claro: { salario: '#257de0', inflacion: '#f47230', gastos: '#00b894', extras: '#6a4ce2' },
  oscuro: { salario: '#338ced', inflacion: '#e76624', gastos: '#00a888', extras: '#9887ef' },
}

const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })
const ejePesos = (n: number) => `$ ${compacto.format(n)}`
const pesos = (n: number | null | undefined) => (n == null ? '—' : formatCurrency(n))
const dolares = (n: number | null) => (n === null ? '—' : formatUsd(n))
const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function Bloque({
  titulo,
  detalle,
  children,
}: {
  titulo: string
  detalle?: string
  children?: ReactNode
}) {
  return (
    <Tarjeta>
      <Texto variante="subtitulo">{titulo}</Texto>
      {!!detalle && <Texto tenue>{detalle}</Texto>}
      {children}
    </Tarjeta>
  )
}

function Renglon({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Texto variante="chico" tenue>
        {titulo}
      </Texto>
      <Texto variante="chico">{valor}</Texto>
    </View>
  )
}

/** Evolución del salario y los extras: contra la inflación, los gastos y el dólar. */
export default function PantallaSalario() {
  const c = useColores()
  const color = COLORES[useColorScheme() === 'dark' ? 'oscuro' : 'claro']
  const { session } = useAuth()
  const [rango, setRango] = useState('12')
  const [tipoDolar, setTipoDolar] = useState<DolarSalario>('mep')
  const [verTodos, setVerTodos] = useState(false)
  const { calculo, cargando, error, inflacion, dolar } = useEvolucionIngresos(
    rango === 'todo' ? null : Number(rango),
    tipoDolar,
  )

  if (!session) return <Redirect href="/login" />
  if (cargando) return <Cargando />
  if (error || !calculo) {
    return (
      <View style={{ flex: 1, padding: 20, backgroundColor: c.fondo }}>
        <Texto style={{ color: c.errorTexto }}>
          No se pudo cargar la evolución: {error?.message}
        </Texto>
      </View>
    )
  }

  const { meses, cambios, contraInflacion, contraGastos } = calculo
  const conSalario = meses.filter((m) => m.salario !== null || m.salarioUsd !== null)
  const ultimo = conSalario.at(-1)
  const conExtras = meses.filter((m) => m.extras !== null)
  const totalExtras = conExtras.reduce((s, m) => s + (m.extras ?? 0), 0)
  const reales = new Map(contraInflacion?.filas.map((f) => [f.periodo, f]))
  const recientes = [...conSalario].reverse()
  const visibles = verTodos ? recientes : recientes.slice(0, 6)

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Segmentado etiquetaAccesible="Período" opciones={RANGOS} valor={rango} onCambio={setRango} />

      {!ultimo ? (
        <Vacio
          icono="trending-up-outline"
          titulo="Todavía no hay un salario cargado"
          detalle="Cargalo como ingreso fijo, o sumá lo que cobrabas en meses anteriores."
          accion="Cargar mi salario"
          onAccion={() =>
            router.push({ pathname: '/ingreso', params: { periodo: periodoActual(), fijo: '1' } })
          }
        />
      ) : (
        <>
          <Bloque
            titulo={
              contraInflacion
                ? fraseResultado(contraInflacion, 'la inflación')
                : 'Tu salario contra la inflación'
            }
            detalle={
              contraInflacion
                ? `Desde ${formatMonthLabel(contraInflacion.desde)} tu salario cambió ${formatCambio(contraInflacion.subioSalario)} y la inflación fue ${formatPorcentaje(contraInflacion.subioInflacion)}.`
                : inflacion.cargando
                  ? 'Buscando la inflación del INDEC...'
                  : inflacion.fallo
                    ? 'No se pudo bajar la inflación del INDEC. Probá más tarde.'
                    : 'Hacen falta al menos dos meses con salario. Podés cargar los anteriores más abajo.'
            }
          >
            {contraInflacion && (
              <>
                <GraficoMeses
                  titulo="Tu salario contra la inflación"
                  periodos={contraInflacion.filas.map((f) => f.periodo)}
                  series={[
                    {
                      nombre: 'Tu salario',
                      color: color.salario,
                      valores: contraInflacion.filas.map((f) => f.salario),
                    },
                    {
                      nombre: 'Para empatar necesitabas',
                      color: color.inflacion,
                      valores: contraInflacion.filas.map((f) => f.paraEmpatar),
                    },
                  ]}
                  formato={formatCurrency}
                  formatoEje={ejePesos}
                />
                <Texto variante="chico" tenue>
                  IPC del INDEC, vía ArgentinaDatos.
                  {contraInflacion.estimados.length > 0 &&
                    ` Sin publicar todavía: ${contraInflacion.estimados.map((m) => formatMonthLabel(`${m}-01`)).join(', ')}. Se estima con la última inflación.`}
                </Texto>
              </>
            )}
          </Bloque>

          <Bloque
            titulo={
              contraGastos
                ? fraseResultado(contraGastos, 'tus gastos')
                : 'Tu salario contra tus gastos'
            }
            detalle={
              contraGastos
                ? `Desde ${formatMonthLabel(contraGastos.desde)} tu salario cambió ${formatCambio(contraGastos.subioSalario)} y lo que gastás ${formatCambio(contraGastos.subioGastos)}.`
                : 'Hacen falta 4 meses seguidos y terminados, con salario y gastos cargados.'
            }
          >
            {contraGastos && (
              <>
                <GraficoMeses
                  titulo="Cuánto subieron tu salario y tus gastos"
                  periodos={contraGastos.filas.map((f) => f.periodo)}
                  series={[
                    {
                      nombre: 'Tu salario',
                      color: color.salario,
                      valores: contraGastos.filas.map((f) => f.subioSalario),
                    },
                    {
                      nombre: 'Tus gastos',
                      color: color.gastos,
                      valores: contraGastos.filas.map((f) => f.subioGastos),
                    },
                  ]}
                  formato={formatCambio}
                  formatoEje={(n) => `${compacto.format(n)} %`}
                />
                <Texto variante="chico" tenue>
                  Los dos son promedios de 3 meses, sin contar el mes en curso. No distingue si algo
                  aumentó de precio o si compraste más.
                </Texto>
              </>
            )}
          </Bloque>

          <Bloque titulo="Tu salario en dólares">
            <Segmentado
              compacto
              etiquetaAccesible="Dólar"
              opciones={DOLARES_SALARIO.map((t) => ({ valor: t, etiqueta: NOMBRE_COTIZACION[t] }))}
              valor={tipoDolar}
              onCambio={setTipoDolar}
            />
            {conSalario.some((m) => m.salarioUsd !== null) ? (
              <>
                <GraficoMeses
                  titulo="Tu salario en dólares"
                  periodos={conSalario.map((m) => m.periodo)}
                  series={[
                    {
                      nombre: 'Tu salario',
                      color: color.salario,
                      valores: conSalario.map((m) => m.salarioUsd),
                    },
                  ]}
                  formato={formatUsd}
                  formatoEje={(n) => compacto.format(n)}
                />
                <Texto variante="chico" tenue>
                  Con el dólar promedio de cada mes.
                </Texto>
              </>
            ) : (
              <Texto tenue>
                {dolar.cargando
                  ? 'Buscando las cotizaciones...'
                  : 'No hay cotizaciones para estos meses. Probá con otro dólar o más tarde.'}
              </Texto>
            )}
          </Bloque>

          <Bloque titulo="Tu salario mes a mes">
            {visibles.map((m, i) => {
              const cambio = cambios[m.periodo]
              const real = reales.get(m.periodo)
              return (
                <View key={m.periodo} style={{ gap: 4 }}>
                  {i > 0 && <Separador />}
                  <View
                    style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 }}
                  >
                    <Texto style={{ fontWeight: '700' }}>
                      {mayusculaInicial(formatMonthLabel(m.periodo))}
                    </Texto>
                    <Texto style={{ fontWeight: '700' }}>{pesos(m.salario)}</Texto>
                  </View>
                  {cambio != null && (
                    <Renglon titulo="Contra el mes anterior" valor={formatCambio(cambio)} />
                  )}
                  <Renglon titulo="En dólares" valor={dolares(m.salarioUsd)} />
                  {real && (
                    <>
                      <Renglon titulo="En pesos de hoy" valor={pesos(real.enPesosDeHoy)} />
                      <Renglon titulo="Contra la inflación" valor={formatCambio(real.diferencia)} />
                    </>
                  )}
                </View>
              )
            })}
            {recientes.length > 6 && (
              <FilaAccion
                icono="list-outline"
                titulo={verTodos ? 'Ver menos' : `Ver los ${recientes.length} meses`}
                abierta={verTodos}
                onPress={() => setVerTodos((v) => !v)}
              />
            )}
          </Bloque>
        </>
      )}

      {conExtras.length > 0 && (
        <Bloque
          titulo="Tus ingresos extra"
          detalle={
            totalExtras > 0
              ? `${formatCurrency(totalExtras)} en total, ${formatCurrency(totalExtras / conExtras.length)} por mes en promedio.`
              : 'No cargaste extras en estos meses. Aguinaldo, bonos y trabajos sueltos van como ingreso variable.'
          }
        >
          {totalExtras > 0 && (
            <>
              <GraficoMeses
                barras
                titulo="Ingresos extra por mes"
                periodos={conExtras.map((m) => m.periodo)}
                series={[
                  {
                    nombre: 'Extras',
                    color: color.extras,
                    valores: conExtras.map((m) => m.extras),
                  },
                ]}
                formato={formatCurrency}
                formatoEje={ejePesos}
              />
              {[...conExtras]
                .reverse()
                .filter((m) => m.extras)
                .map((m) => (
                  <Renglon
                    key={m.periodo}
                    titulo={mayusculaInicial(formatMonthLabel(m.periodo))}
                    valor={`${pesos(m.extras)} · ${dolares(m.extrasUsd)}`}
                  />
                ))}
            </>
          )}
        </Bloque>
      )}

      <Tarjeta style={{ paddingVertical: 4 }}>
        <FilaAccion
          icono="time-outline"
          titulo="Salarios de meses anteriores"
          detalle="Lo que cobrabas antes de usar la app"
          onPress={() => router.push('/salario-anterior')}
        />
      </Tarjeta>
    </ScrollView>
  )
}
