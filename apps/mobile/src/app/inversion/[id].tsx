import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatDate } from '@finanzasjg/core/formatters'
import type { AjusteInversion, MovimientoInversion } from '@finanzasjg/core/inversiones/api'
import {
  CAPITALIZACIONES,
  curvasDeInversion,
  formatTasa,
  fraseRendimiento,
  puestoYGanado,
  rendimientoReal,
  type Inversion,
} from '@finanzasjg/core/inversiones/calcular'
import {
  useBorrarAjusteInversion,
  useBorrarMovimientoInversion,
  useDescontarInflacion,
  useHistoriaInversion,
  useInversiones,
} from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../../componentes/Aviso'
import { ControlInflacion, Plazos } from '../../componentes/ControlesProyeccion'
import { GraficoProyeccion } from '../../componentes/GraficoProyeccion'
import {
  Boton,
  Cargando,
  FilaLista,
  Interruptor,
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
import type { NombreIcono } from '../../lib/identidad'
import { useColores } from '../../lib/tema'

/** Una inversión: su proyección, lo que rindió de verdad y sus movimientos. */
export default function PantallaInversion() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: inversiones, isLoading } = useInversiones()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const inversion = inversiones?.find((i) => i.id === id)
  if (!inversion) return <Texto style={{ padding: 16 }}>No se encontró la inversión.</Texto>
  return <Detalle key={id} inversion={inversion} />
}

function Detalle({ inversion }: { inversion: Inversion }) {
  const c = useColores()
  const { data: historia, isLoading, error } = useHistoriaInversion(inversion.id)
  const inflacion = useDescontarInflacion(inversion.moneda)
  const borrarMovimiento = useBorrarMovimientoInversion()
  const borrarAjuste = useBorrarAjusteInversion()
  const avisar = useAviso()
  const [anios, setAnios] = useState(10)
  const [conAporte, setConAporte] = useState(true)

  const enMoneda = (monto: number) => formatEnMoneda(inversion.moneda, monto)
  const conSigno = (monto: number) => `${monto < 0 ? '−' : '+'} ${enMoneda(Math.abs(monto))}`
  const ajustes = historia?.ajustes ?? []
  const flujos = historia?.flujos ?? []
  const real = rendimientoReal(inversion, ajustes, flujos)
  const sinInflacion = inflacion.publicada
    ? rendimientoReal(inversion, ajustes, flujos, inflacion.publicada)
    : null
  const { puesto, ganado } = puestoYGanado(inversion, flujos)
  const curvas = curvasDeInversion(inversion, real?.ultimo.tna, {
    anios,
    conAporte,
    inflacion: inflacion.anual,
  })
  const cadaCuanto = CAPITALIZACIONES.find(([n]) => n === inversion.capitalizacion)?.[1] ?? ''
  const filas = [...flujos, ...ajustes].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || Date.parse(b.creado) - Date.parse(a.creado),
  )
  const fallo = (error ?? borrarMovimiento.error ?? borrarAjuste.error) as Error | null

  const mover = (sentido: 'invertir' | 'retirar') =>
    router.push({ pathname: '/inversion/mover', params: { id: inversion.id, sentido } })

  const deshacer = async (fila: MovimientoInversion | AjusteInversion) => {
    const esAjuste = fila.tipo === 'ajuste'
    const ok = await confirmar(
      esAjuste ? 'Borrar ajuste' : 'Borrar movimiento',
      esAjuste
        ? 'El capital vuelve a ser el de antes de este ajuste.'
        : fila.monto > 0
          ? `${enMoneda(fila.monto)} vuelven a estar disponibles.`
          : `${enMoneda(-fila.monto)} vuelven a la inversión.`,
      'Borrar',
    )
    if (!ok) return
    try {
      await (esAjuste ? borrarAjuste : borrarMovimiento).mutateAsync(fila.id)
      avisar(esAjuste ? 'Ajuste borrado' : 'Movimiento borrado')
    } catch {
      // El motivo se muestra arriba de la lista.
    }
  }

  const fila = (f: MovimientoInversion | AjusteInversion) => {
    const esAjuste = f.tipo === 'ajuste'
    const icono: NombreIcono = esAjuste
      ? 'create-outline'
      : f.monto > 0
        ? 'add-outline'
        : 'arrow-up-outline'
    const sePuedeBorrar = esAjuste || f.sePuedeBorrar
    return (
      <FilaLista
        identidad={{ icono, color: c.textoSuave, fondo: c.suave }}
        titulo={esAjuste ? 'Ajustaste el capital' : f.titulo}
        detalle={[fechaCercana(f.fecha), f.nota].filter(Boolean).join(' · ')}
        monto={esAjuste ? enMoneda(f.capital) : conSigno(f.monto)}
        accessibilityHint={sePuedeBorrar ? 'Borrar' : undefined}
        onPress={sePuedeBorrar ? () => void deshacer(f) : undefined}
      />
    )
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fondo }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: inversion.nombre }} />
      <TarjetaDestacada>
        <View style={{ gap: 4 }}>
          <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
            {inversion.fechaAjuste
              ? `Capital, según tu ajuste del ${formatDate(inversion.fechaAjuste)}`
              : 'Capital, sin intereses hasta que lo ajustes'}
          </Texto>
          <Monto
            texto={enMoneda(inversion.capital)}
            tamano={34}
            color={c.sobreDestacado}
            colorDecimales={c.sobreDestacadoSuave}
          />
        </View>
        {historia && (
          <Texto style={{ color: c.sobreDestacado, fontWeight: '700' }}>
            Pusiste {enMoneda(puesto)}
            {real ? ` y ${ganado < 0 ? 'perdiste' : 'ganaste'} ${enMoneda(Math.abs(ganado))}` : ''}
          </Texto>
        )}
        <Texto variante="chico" style={{ color: c.sobreDestacadoSuave }}>
          TNA estimada {formatTasa(inversion.tna)}. El interés se suma {cadaCuanto.toLowerCase()}.
          {inversion.aporteAutomatico !== null
            ? ` Se invierten ${enMoneda(inversion.aporteAutomatico)} al armar cada mes.`
            : ''}
        </Texto>
      </TarjetaDestacada>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Boton titulo="Invertir" icono="add" compacto onPress={() => mover('invertir')} />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Retirar"
            icono="arrow-up-outline"
            secundario
            compacto
            desactivado={inversion.capital <= 0}
            onPress={() => mover('retirar')}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Ajustar capital"
            variante="suave"
            compacto
            onPress={() =>
              router.push({ pathname: '/inversion/ajustar', params: { id: inversion.id } })
            }
          />
        </View>
        <View style={{ flex: 1 }}>
          <Boton
            titulo="Editar"
            variante="suave"
            compacto
            onPress={() =>
              router.push({ pathname: '/inversion/editar', params: { id: inversion.id } })
            }
          />
        </View>
      </View>

      <Seccion titulo="Cuánto puede crecer" />
      <Plazos anios={anios} onCambio={setAnios} />
      <Tarjeta>
        <GraficoProyeccion curvas={curvas} moneda={inversion.moneda} />
        {inversion.aporteAutomatico !== null && (
          <Interruptor
            titulo="Contar el aporte de cada mes"
            valor={conAporte}
            onCambio={setConAporte}
          />
        )}
        <ControlInflacion inflacion={inflacion} />
        <Texto variante="chico" tenue>
          Es una cuenta con una tasa fija, no una promesa: el rendimiento real va a variar.
          {inflacion.activa && inversion.aporteAutomatico !== null
            ? ' Los aportes se cuentan siempre por el mismo monto, sin aumentarlos con la inflación.'
            : ''}
        </Texto>
      </Tarjeta>

      <Seccion titulo="Cuánto rindió de verdad" />
      <Tarjeta>
        {!real ? (
          <Texto tenue>
            Tocá «Ajustar capital» y decí cuánto tenés hoy: la app calcula cuánto rindió y qué TNA
            real tuviste, contando desde cuándo estuvo cada aporte.
          </Texto>
        ) : (
          <>
            <Texto variante="subtitulo">{fraseRendimiento(real.ultimo)}</Texto>
            <Texto tenue>
              Del {formatDate(real.ultimo.desde)} al {formatDate(real.ultimo.hasta)}: pusiste{' '}
              {enMoneda(real.ultimo.puesto)}, tenías {enMoneda(real.ultimo.final)} y la diferencia
              es {conSigno(real.ultimo.ganancia)}.
            </Texto>
            {sinInflacion && (
              <Texto tenue>
                Descontando la inflación, la diferencia es {conSigno(sinInflacion.ultimo.ganancia)}
                {sinInflacion.ultimo.anual !== null
                  ? ` y el rendimiento por año, ${formatTasa(sinInflacion.ultimo.anual)}`
                  : ''}
                .
              </Texto>
            )}
            {real.tramos.length > 1 &&
              [...real.tramos].reverse().map((t, i) => (
                <View key={i} style={{ gap: 4 }}>
                  <Separador />
                  <Texto variante="chico" tenue>
                    {formatDate(t.desde)} al {formatDate(t.hasta)}
                  </Texto>
                  <Texto style={{ fontWeight: '700' }}>
                    {conSigno(t.ganancia)}
                    {t.tna !== null ? ` · TNA ${formatTasa(t.tna)}` : ''}
                  </Texto>
                </View>
              ))}
          </>
        )}
      </Tarjeta>

      <Seccion titulo="Movimientos" />
      {fallo && <Texto style={{ color: c.peligro }}>{fallo.message}</Texto>}
      <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
        {isLoading ? (
          <Cargando />
        ) : !filas.length ? (
          <Texto tenue style={{ paddingVertical: 16, textAlign: 'center' }}>
            Todavía no hay movimientos.
          </Texto>
        ) : (
          filas.map((f, i) => (
            <View key={f.id}>
              {i > 0 && <Separador />}
              {fila(f)}
            </View>
          ))
        )}
      </Tarjeta>
      {filas.some((f) => f.tipo === 'ajuste' || f.sePuedeBorrar) && (
        <Texto variante="chico" tenue style={{ textAlign: 'center' }}>
          Tocá un movimiento o un ajuste para borrarlo.
        </Texto>
      )}
    </ScrollView>
  )
}
