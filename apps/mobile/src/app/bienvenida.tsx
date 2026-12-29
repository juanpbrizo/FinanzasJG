import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { formatCurrency, hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import { useConfigurarInicio } from '@finanzasjg/core/inicio/hooks'
import { FONDOS_SUGERIDOS, FONDO_DE_TAGS, montoSugerido } from '@finanzasjg/core/inicio/sugeridos'
import { useGuardarUsaFondos } from '@finanzasjg/core/preferencias/hooks'
import { useAviso } from '../componentes/Aviso'
import { CampoMonto, Formulario, MensajeError, MontoPrincipal } from '../componentes/Formulario'
import { Boton, IconoTile, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { useIdentidadFondo } from '../lib/identidad'
import { leerMonto, montoParaEditar } from '../lib/monto'
import { useColores } from '../lib/tema'

/** Primer uso: ingreso y fondos sugeridos, para no arrancar de una pantalla vacía. */
export default function PantallaBienvenida() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const { session } = useAuth()
  const avisar = useAviso()
  const configurar = useConfigurarInicio()
  const guardarModo = useGuardarUsaFondos()
  const [paso, setPaso] = useState<1 | 2>(1)
  const [textoIngreso, setTextoIngreso] = useState('')
  const [elegidos, setElegidos] = useState(
    () => new Set(FONDOS_SUGERIDOS.filter((f) => f.incluido).map((f) => f.nombre)),
  )
  // Solo lo que la persona cambió; el resto sigue al ingreso.
  const [montos, setMontos] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />

  const ingreso = textoIngreso ? leerMonto(textoIngreso) : 0
  const textoMonto = (nombre: string, porcentaje: number) =>
    montos[nombre] ?? montoParaEditar(montoSugerido(ingreso, porcentaje))

  const fondos = FONDOS_SUGERIDOS.filter((f) => elegidos.has(f.nombre)).map((f) => {
    const texto = textoMonto(f.nombre, f.porcentaje)
    return { ...f, monto: texto ? leerMonto(texto) : 0 }
  })
  const repartido = fondos.reduce((s, f) => s + (Number.isFinite(f.monto) ? f.monto : 0), 0)
  const libre = ingreso - repartido

  const alternar = (nombre: string) =>
    setElegidos((previos) => {
      const nuevos = new Set(previos)
      if (!nuevos.delete(nombre)) nuevos.add(nombre)
      return nuevos
    })

  const seguir = () => {
    if (!Number.isFinite(ingreso) || ingreso < 0) return setError('Revisá el monto.')
    setError(null)
    return setPaso(2)
  }

  const terminar = async (sinFondos = false) => {
    setError(null)
    const mal = fondos.find((f) => !Number.isFinite(f.monto) || f.monto < 0)
    if (!sinFondos && !fondos.length) return setError('Elegí al menos un fondo.')
    if (!sinFondos && mal) return setError(`Revisá el monto de ${mal.nombre}.`)
    try {
      // Se guarda también "con fondos", por si antes falló el otro camino.
      await guardarModo.mutateAsync(!sinFondos)
      await configurar.mutateAsync({
        periodo: periodoActual(),
        fecha: hoyLocal(),
        ingreso,
        fondos: sinFondos ? [FONDO_DE_TAGS] : fondos,
      })
      router.dismissTo('/')
      avisar('¡Listo! Tu mes está armado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const ocupado = guardarModo.isPending || configurar.isPending

  if (paso === 1) {
    return (
      <Formulario
        key="ingreso"
        pie={
          <>
            <MensajeError>{error}</MensajeError>
            <Boton titulo={ingreso > 0 ? 'Seguir' : 'Prefiero cargarlo después'} onPress={seguir} />
          </>
        }
      >
        <View style={{ gap: 8 }}>
          <Texto variante="chico" tenue>
            Paso 1 de 2
          </Texto>
          <Texto variante="seccion">¿Cuánta plata te entra por mes?</Texto>
          <Texto tenue>
            Sumá el sueldo y cualquier otro ingreso fijo. Un número aproximado alcanza: lo podés
            cambiar cuando quieras.
          </Texto>
        </View>
        <MontoPrincipal
          etiqueta="Ingreso por mes"
          value={textoIngreso}
          onChangeText={setTextoIngreso}
          placeholder="0"
          autoFocus
          onSubmitEditing={seguir}
        />
      </Formulario>
    )
  }

  return (
    <Formulario
      key="fondos"
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          {ingreso > 0 && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Texto tenue>{libre >= 0 ? 'Te queda sin repartir' : 'Repartiste de más'}</Texto>
              <Texto style={{ fontWeight: '800', color: libre >= 0 ? c.okTexto : c.peligro }}>
                {formatCurrency(Math.abs(libre))}
              </Texto>
            </View>
          )}
          <Boton
            titulo={ocupado ? 'Armando…' : 'Armar mi mes'}
            desactivado={ocupado}
            onPress={() => terminar()}
          />
        </>
      }
    >
      <View style={{ gap: 8 }}>
        <Texto variante="chico" tenue>
          Paso 2 de 2
        </Texto>
        <Texto variante="seccion">¿En qué la repartís?</Texto>
        <Texto tenue>
          Cada fondo es un sobre con plata para el mes. Marcá los que uses y ajustá los montos;
          después podés cambiar nombres y categorías.
        </Texto>
      </View>
      <Tarjeta>
        <Texto variante="subtitulo">¿Preferís no repartirla?</Texto>
        <Texto variante="chico" tenue>
          Ves un solo total de plata disponible y le ponés un tag a cada gasto. Lo podés cambiar
          después en Ajustes.
        </Texto>
        <Boton
          titulo="Usar la app sin fondos"
          variante="suave"
          desactivado={ocupado}
          onPress={() => terminar(true)}
        />
      </Tarjeta>
      <View style={{ gap: 12 }}>
        {FONDOS_SUGERIDOS.map((f) => {
          const marcado = elegidos.has(f.nombre)
          return (
            <Tarjeta key={f.nombre}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={f.nombre}
                accessibilityState={{ checked: marcado }}
                aria-checked={marcado}
                onPress={() => alternar(f.nombre)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  minHeight: 48,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <IconoTile identidad={identidad(f.nombre)} tamano={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto variante="subtitulo">{f.nombre}</Texto>
                  <Texto variante="chico" tenue>
                    {f.categorias.join(', ')}
                  </Texto>
                </View>
                <Ionicons
                  name={marcado ? 'checkmark-circle' : 'ellipse-outline'}
                  size={26}
                  color={marcado ? c.primario : c.textoTenue}
                />
              </Pressable>
              {marcado && (
                <CampoMonto
                  etiqueta="Por mes"
                  accessibilityLabel={`Por mes para ${f.nombre}`}
                  value={textoMonto(f.nombre, f.porcentaje)}
                  onChangeText={(v) => setMontos((m) => ({ ...m, [f.nombre]: v }))}
                  placeholder="0"
                />
              )}
            </Tarjeta>
          )
        })}
      </View>
      <Boton titulo="Volver al ingreso" secundario onPress={() => setPaso(1)} />
    </Formulario>
  )
}
