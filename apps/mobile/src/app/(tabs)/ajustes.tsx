import Constants from 'expo-constants'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, ScrollView, Switch, View } from 'react-native'
import { router } from 'expo-router'
import { useGuardarUsaFondos, usePreferenciasCuenta } from '@finanzasjg/core/preferencias/hooks'
import { autenticar, bloqueoDisponible } from '../../componentes/Bloqueo'
import { Segmentado } from '../../componentes/Segmentado'
import { IconoTile, Pantalla, Separador, Tarjeta, Texto } from '../../componentes/ui'
import { useTono, type NombreIcono } from '../../lib/identidad'
import { useAuth } from '../../lib/auth'
import { pedirPermisoAvisos } from '../../lib/avisos'
import { usePendientes } from '../../lib/pendientes'
import { usePreferencias } from '../../lib/preferencias'
import { useColores } from '../../lib/tema'

function Grupo({ titulo }: { titulo: string }) {
  return (
    <Texto
      variante="etiqueta"
      tenue
      style={{ textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 10, marginLeft: 4 }}
    >
      {titulo}
    </Texto>
  )
}

/** Fila de ajustes que lleva a otra pantalla. */
function Enlace({
  icono,
  color,
  fondo,
  titulo,
  onPress,
  peligro,
}: {
  icono: NombreIcono
  color: string
  fondo: string
  titulo: string
  onPress: () => void
  peligro?: boolean
}) {
  const c = useColores()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <IconoTile identidad={{ icono, color, fondo }} tamano={34} />
      <Texto
        variante="subtitulo"
        style={{ flex: 1, fontSize: 15, color: peligro ? c.peligro : c.texto }}
      >
        {titulo}
      </Texto>
      {!peligro && <Ionicons name="chevron-forward" size={18} color={c.textoTenue} />}
    </Pressable>
  )
}

function Opcion({
  titulo,
  detalle,
  valor,
  onCambio,
}: {
  titulo: string
  detalle: string
  valor: boolean
  onCambio: (valor: boolean) => void
}) {
  const c = useColores()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="subtitulo" style={{ fontSize: 15 }}>
          {titulo}
        </Texto>
        <Texto variante="chico" tenue>
          {detalle}
        </Texto>
      </View>
      <Switch
        accessibilityLabel={titulo}
        value={valor}
        onValueChange={onCambio}
        trackColor={{ true: c.primario, false: c.borde }}
        thumbColor="#FFFFFF"
      />
    </View>
  )
}

export default function PantallaAjustes() {
  const c = useColores()
  const tono = useTono()
  const { session, salir } = useAuth()
  const { preferencias, cambiar } = usePreferencias()
  const { data: cuenta } = usePreferenciasCuenta()
  const guardarModo = useGuardarUsaFondos()
  const sinFondos = cuenta?.usaFondos === false
  const queryClient = useQueryClient()
  const { pendientes } = usePendientes()
  const [aviso, setAviso] = useState<string | null>(null)

  const cambiarAvisos = async (valor: boolean) => {
    setAviso(null)
    if (valor && !(await pedirPermisoAvisos())) {
      setAviso('Activá las notificaciones de FinanzasJG en los ajustes del teléfono.')
      return
    }
    await cambiar('avisosPresupuesto', valor)
  }

  const cambiarVencimientos = async (valor: boolean) => {
    setAviso(null)
    if (valor && !(await pedirPermisoAvisos())) {
      setAviso('Activá las notificaciones de FinanzasJG en los ajustes del teléfono.')
      return
    }
    await cambiar('avisosVencimientos', valor)
    // Se reprograman con la preferencia nueva.
    queryClient.invalidateQueries({ queryKey: ['fondos', 'resumenes_a_pagar'] })
  }

  const cambiarBloqueo = async (valor: boolean) => {
    setAviso(null)
    if (valor) {
      if (!(await bloqueoDisponible())) {
        setAviso('Configurá una huella, Face ID o PIN en el teléfono para usar el bloqueo.')
        return
      }
      // Se confirma una vez para no quedar afuera por error.
      if (!(await autenticar('Confirmá para activar el bloqueo'))) return
    }
    await cambiar('bloqueo', valor)
  }

  const sinSubir = pendientes.length

  return (
    <Pantalla>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingTop: 8,
          paddingBottom: 8,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: c.tarjeta,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="chevron-back" size={22} color={c.texto} />
        </Pressable>
        <Texto variante="titulo">Ajustes</Texto>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingBottom: 32 }}
      >
        <Tarjeta style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: c.seleccion,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Texto style={{ color: c.sobreSeleccion, fontWeight: '800', fontSize: 14 }}>
              {(session?.user.email ?? '?').slice(0, 2).toUpperCase()}
            </Texto>
          </View>
          <View style={{ flex: 1 }}>
            <Texto variante="chico" tenue>
              Sesión iniciada como
            </Texto>
            <Texto variante="subtitulo" numberOfLines={1} style={{ fontSize: 15 }}>
              {session?.user.email}
            </Texto>
          </View>
        </Tarjeta>

        <Grupo titulo="Cómo manejás tu plata" />
        <Tarjeta>
          <Segmentado
            etiquetaAccesible="Cómo manejás tu plata"
            opciones={[
              { valor: 'con', etiqueta: 'Con fondos' },
              { valor: 'sin', etiqueta: 'Sin fondos' },
            ]}
            valor={sinFondos ? 'sin' : 'con'}
            desactivado={!cuenta || guardarModo.isPending}
            onCambio={(v) => {
              if ((v === 'sin') !== sinFondos) guardarModo.mutate(v === 'con')
            }}
          />
          <Texto variante="chico" tenue>
            {sinFondos
              ? 'Ves un solo total de plata disponible. De ahí salen tus gastos, con un tag cada uno, y lo que guardás.'
              : 'Repartís la plata del mes en fondos, cada uno con su tope y un aviso cuando se está por terminar.'}{' '}
            Vale también para la web y podés cambiarlo cuando quieras: no se borra nada.
          </Texto>
          {guardarModo.error && (
            <Texto variante="chico" style={{ color: c.errorTexto }}>
              {(guardarModo.error as Error).message}
            </Texto>
          )}
        </Tarjeta>

        <Grupo titulo="Tu plan del mes" />
        <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
          <Enlace
            icono={sinFondos ? 'pricetags-outline' : 'layers-outline'}
            {...tono('azul')}
            titulo={sinFondos ? 'Tags' : 'Fondos y categorías'}
            onPress={() => router.push('/plantilla')}
          />
          <Separador />
          <Enlace
            icono="color-wand-outline"
            {...tono('violeta')}
            titulo={sinFondos ? 'Reglas de tags' : 'Reglas de categorías'}
            onPress={() => router.push('/reglas')}
          />
          <Separador />
          <Enlace
            icono="repeat-outline"
            {...tono('naranja')}
            titulo="Servicios y suscripciones"
            onPress={() => router.push('/servicios')}
          />
        </Tarjeta>

        <Grupo titulo="Datos" />
        <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
          <Enlace
            icono="cloud-upload-outline"
            {...tono('azul')}
            titulo="Importar extracto o resumen"
            onPress={() => router.push('/importar')}
          />
          <Separador />
          <Enlace
            icono="trending-up-outline"
            {...tono('azul')}
            titulo="Ingresos y salario"
            onPress={() => router.push('/salario')}
          />
          <Separador />
          <Enlace
            icono="bar-chart-outline"
            color={c.okTexto}
            fondo={c.okFondo}
            titulo="Evolución anual"
            onPress={() => router.push('/anual')}
          />
          <Separador />
          <Enlace
            icono="logo-usd"
            color={c.alertaTexto}
            fondo={c.avisoFondo}
            titulo="Cotización del dólar"
            onPress={() => router.push('/dolar')}
          />
          <Separador />
          <Enlace
            icono="download-outline"
            {...tono('violeta')}
            titulo="Exportar o borrar mis datos"
            onPress={() => router.push('/mis-datos')}
          />
        </Tarjeta>

        {preferencias && (
          <>
            <Grupo titulo="Avisos y seguridad" />
            <Tarjeta style={{ paddingVertical: 6, gap: 0 }}>
              {!sinFondos && (
                <>
                  <Opcion
                    titulo="Avisos de presupuesto"
                    detalle="Te avisa cuando un fondo llega al 80 % o te pasás."
                    valor={preferencias.avisosPresupuesto}
                    onCambio={cambiarAvisos}
                  />
                  <Separador />
                </>
              )}
              <Opcion
                titulo="Avisos de vencimiento de tarjetas"
                detalle="Dos días antes de que venza un resumen sin pagar."
                valor={preferencias.avisosVencimientos}
                onCambio={cambiarVencimientos}
              />
              <Separador />
              <Opcion
                titulo="Bloqueo con huella o Face ID"
                detalle="Lo pide al abrir la app y al volver después de un minuto."
                valor={preferencias.bloqueo}
                onCambio={cambiarBloqueo}
              />
            </Tarjeta>
          </>
        )}
        {aviso && <Texto style={{ color: c.errorTexto }}>{aviso}</Texto>}
        {sinSubir > 0 && (
          <Texto variante="chico" style={{ color: c.errorTexto }}>
            Tenés {sinSubir} {sinSubir === 1 ? 'gasto' : 'gastos'} sin subir: si cerrás sesión se
            pierden.
          </Texto>
        )}
        <Tarjeta style={{ paddingVertical: 4, gap: 0, marginTop: 10 }}>
          <Enlace
            icono="log-out-outline"
            color={c.peligro}
            fondo={c.errorFondo}
            titulo="Cerrar sesión"
            peligro
            onPress={() => salir()}
          />
        </Tarjeta>
        <Texto variante="chico" tenue style={{ textAlign: 'center', marginTop: 8 }}>
          FinanzasJG {Constants.expoConfig?.version ?? ''}
        </Texto>
      </ScrollView>
    </Pantalla>
  )
}
