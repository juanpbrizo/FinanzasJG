import Constants from 'expo-constants'
import { View } from 'react-native'
import { Boton, Pantalla, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'

export default function PantallaAjustes() {
  const { session, salir } = useAuth()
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
        <Texto variante="chico" tenue>
          Los fondos, la plantilla, los ingresos y el cierre de mes se manejan por ahora desde la
          web.
        </Texto>
        <Boton titulo="Cerrar sesión" secundario onPress={() => salir()} />
        <Texto variante="chico" tenue style={{ textAlign: 'center' }}>
          FinanzasJG {Constants.expoConfig?.version ?? ''}
        </Texto>
      </View>
    </Pantalla>
  )
}
