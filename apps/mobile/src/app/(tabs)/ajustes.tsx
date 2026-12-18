import Constants from 'expo-constants'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Switch, View } from 'react-native'
import { router } from 'expo-router'
import { autenticar, bloqueoDisponible } from '../../componentes/Bloqueo'
import { Boton, Pantalla, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { pedirPermisoAvisos } from '../../lib/avisos'
import { usePendientes } from '../../lib/pendientes'
import { usePreferencias } from '../../lib/preferencias'
import { useColores } from '../../lib/tema'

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
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto>{titulo}</Texto>
        <Texto variante="chico" tenue>
          {detalle}
        </Texto>
      </View>
      <Switch accessibilityLabel={titulo} value={valor} onValueChange={onCambio} />
    </View>
  )
}

export default function PantallaAjustes() {
  const c = useColores()
  const { session, salir } = useAuth()
  const { preferencias, cambiar } = usePreferencias()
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
      <View style={{ gap: 12, paddingVertical: 12 }}>
        <Texto variante="titulo">Ajustes</Texto>
        <Tarjeta>
          <Texto variante="chico" tenue>
            Sesión iniciada como
          </Texto>
          <Texto>{session?.user.email}</Texto>
        </Tarjeta>
        {preferencias && (
          <Tarjeta>
            <Opcion
              titulo="Avisos de presupuesto"
              detalle="Te avisa cuando un fondo llega al 80 % o te pasás."
              valor={preferencias.avisosPresupuesto}
              onCambio={cambiarAvisos}
            />
            <View style={{ height: 1, backgroundColor: c.borde }} />
            <Opcion
              titulo="Avisos de vencimiento de tarjetas"
              detalle="Dos días antes de que venza un resumen sin pagar."
              valor={preferencias.avisosVencimientos}
              onCambio={cambiarVencimientos}
            />
            <View style={{ height: 1, backgroundColor: c.borde }} />
            <Opcion
              titulo="Bloqueo con huella o Face ID"
              detalle="Lo pide al abrir la app y al volver después de un minuto."
              valor={preferencias.bloqueo}
              onCambio={cambiarBloqueo}
            />
          </Tarjeta>
        )}
        {aviso && <Texto style={{ color: c.errorTexto }}>{aviso}</Texto>}
        <Boton
          titulo="Plantilla de fondos y categorías"
          secundario
          onPress={() => router.push('/plantilla')}
        />
        <Boton titulo="Reglas de categorías" secundario onPress={() => router.push('/reglas')} />
        <Boton titulo="Cotización del dólar" secundario onPress={() => router.push('/dolar')} />
        {sinSubir > 0 && (
          <Texto variante="chico" style={{ color: c.errorTexto }}>
            Tenés {sinSubir} {sinSubir === 1 ? 'gasto' : 'gastos'} sin subir: si cerrás sesión se
            pierden.
          </Texto>
        )}
        <Boton titulo="Cerrar sesión" secundario onPress={() => salir()} />
        <Texto variante="chico" tenue style={{ textAlign: 'center' }}>
          FinanzasJG {Constants.expoConfig?.version ?? ''}
        </Texto>
      </View>
    </Pantalla>
  )
}
