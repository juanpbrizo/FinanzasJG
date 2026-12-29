import { useState } from 'react'
import { View } from 'react-native'
import { Redirect, router } from 'expo-router'
import {
  errorDeSimulacion,
  formatProyectado,
  proyectar,
  type Capitalizacion,
} from '@finanzasjg/core/inversiones/calcular'
import { useDescontarInflacion } from '@finanzasjg/core/inversiones/hooks'
import type { Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { CampoCapitalizacion, ControlInflacion, Plazos } from '../componentes/ControlesProyeccion'
import { CampoMonto, Formulario, MensajeError } from '../componentes/Formulario'
import { GraficoProyeccion } from '../componentes/GraficoProyeccion'
import { Segmentado } from '../componentes/Segmentado'
import { Boton, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

interface Escrito {
  capital: string
  aporte: string
  tna: string
  capitalizacion: Capitalizacion
}
const VACIA: Escrito = { capital: '', aporte: '', tna: '', capitalizacion: 6 }
const leer = (o: Escrito) => ({
  capital: o.capital.trim() ? leerMonto(o.capital) : 0,
  aporteMensual: o.aporte.trim() ? leerMonto(o.aporte) : 0,
  tna: leerMonto(o.tna),
  capitalizacion: o.capitalizacion,
})

function Opcion({
  titulo,
  datos,
  onCambio,
  sufijo,
}: {
  titulo: string
  datos: Escrito
  onCambio: (datos: Escrito) => void
  sufijo: string
}) {
  const cambiar = (campo: keyof Escrito) => (texto: string) =>
    onCambio({ ...datos, [campo]: texto })
  return (
    <Tarjeta style={{ gap: 14 }}>
      <Texto variante="subtitulo">{titulo}</Texto>
      <CampoMonto
        etiqueta={`Capital inicial${sufijo}`}
        value={datos.capital}
        onChangeText={cambiar('capital')}
        placeholder="0"
      />
      <CampoMonto
        etiqueta={`Aporte por mes${sufijo}`}
        value={datos.aporte}
        onChangeText={cambiar('aporte')}
        placeholder="0"
      />
      <CampoMonto
        etiqueta="TNA (%)"
        value={datos.tna}
        onChangeText={cambiar('tna')}
        placeholder="0"
      />
      <CampoCapitalizacion
        valor={datos.capitalizacion}
        onCambio={(capitalizacion) => onCambio({ ...datos, capitalizacion })}
      />
    </Tarjeta>
  )
}

/** Simulador: prueba una inversión, o compara dos, sin mover plata. */
export default function PantallaSimulador() {
  const { session } = useAuth()
  const [moneda, setMoneda] = useState<Moneda>('ARS')
  const [anios, setAnios] = useState(10)
  const [a, setA] = useState(VACIA)
  const [b, setB] = useState<Escrito | null>(null)
  const inflacion = useDescontarInflacion(moneda)
  if (!session) return <Redirect href="/login" />

  const opciones = [
    { clave: 'a' as const, nombre: b ? 'Opción A' : 'Con interés', datos: leer(a) },
    ...(b ? [{ clave: 'b' as const, nombre: 'Opción B', datos: leer(b) }] : []),
  ]
  const sinEmpezar = !a.capital && !a.aporte && !a.tna
  const error = opciones.map((o) => errorDeSimulacion(o.datos)).find(Boolean)
  const curvas = error
    ? null
    : opciones.map((o) => ({ ...o, puntos: proyectar(o.datos, anios, inflacion.anual) }))
  const sufijo = moneda === 'USD' ? ' (USD)' : ''

  const crear = ({ capital, aporteMensual, tna, capitalizacion }: ReturnType<typeof leer>) =>
    router.push({
      pathname: '/inversion/editar',
      params: {
        capital: String(capital),
        aporte: String(aporteMensual),
        tna: String(tna),
        capitalizacion: String(capitalizacion),
        moneda,
      },
    })

  return (
    <Formulario>
      <Texto tenue>Probá una inversión antes de empezarla. Nada de esto toca tu plata.</Texto>
      <Segmentado
        etiquetaAccesible="Moneda"
        opciones={[
          { valor: 'ARS', etiqueta: 'Pesos' },
          { valor: 'USD', etiqueta: 'Dólares' },
        ]}
        valor={moneda}
        onCambio={setMoneda}
      />
      <Opcion titulo={b ? 'Opción A' : 'Tu inversión'} datos={a} onCambio={setA} sufijo={sufijo} />
      {b && <Opcion titulo="Opción B" datos={b} onCambio={setB} sufijo={sufijo} />}
      <Boton
        titulo={b ? 'Quitar la opción B' : 'Comparar con otra'}
        variante="suave"
        compacto
        onPress={() => setB(b ? null : a)}
      />
      <Plazos anios={anios} onCambio={setAnios} />
      <Tarjeta>
        {!curvas && sinEmpezar && (
          <Texto tenue>Completá los datos de arriba para ver la curva.</Texto>
        )}
        {!curvas && !sinEmpezar && <MensajeError>{error}</MensajeError>}
        {curvas && <GraficoProyeccion curvas={curvas} moneda={moneda} mostrarPuesto={!b} />}
        <ControlInflacion inflacion={inflacion} />
      </Tarjeta>
      {curvas?.map((curva) => {
        const fin = curva.puntos[anios]
        return (
          <Tarjeta key={curva.clave}>
            <View style={{ gap: 2 }}>
              <Texto variante="chico" tenue>
                {b ? `${curva.nombre}, en` : 'En'} {anios} años tendrías
              </Texto>
              <Texto variante="seccion">{formatProyectado(moneda, fin.total)}</Texto>
              <Texto variante="chico" tenue>
                {formatProyectado(moneda, fin.puesto)} los ponés vos y{' '}
                {formatProyectado(moneda, fin.total - fin.puesto)} es lo que rinde.
              </Texto>
            </View>
            <Boton titulo="Crear esta inversión" compacto onPress={() => crear(curva.datos)} />
          </Tarjeta>
        )
      })}
      {curvas && (
        <Texto variante="chico" tenue>
          Es una cuenta con una tasa fija, no una promesa: el rendimiento real va a variar.
          {inflacion.activa
            ? ' Los aportes se cuentan siempre por el mismo monto, sin aumentarlos con la inflación.'
            : ''}
        </Texto>
      )}
    </Formulario>
  )
}
