import { Pressable, View } from 'react-native'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { usePendientes } from '../lib/pendientes'
import { useColores } from '../lib/tema'
import { Texto } from './ui'

/** N4: gastos cargados sin conexion que todavia no se subieron. */
export function Pendientes() {
  const c = useColores()
  const { pendientes, sincronizando, sincronizar, descartar } = usePendientes()
  if (!pendientes.length) return null

  const esperando = pendientes.filter((p) => !p.error)
  const rechazados = pendientes.filter((p) => p.error)

  return (
    <View style={{ gap: 8 }}>
      {esperando.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Intenta subirlos ahora"
          onPress={() => sincronizar()}
          style={{ backgroundColor: c.avisoFondo, borderRadius: 12, padding: 12, gap: 2 }}
        >
          <Texto style={{ color: c.avisoTexto, fontWeight: '600' }}>
            {sincronizando
              ? 'Subiendo gastos guardados…'
              : esperando.length === 1
                ? '1 gasto esperando conexión'
                : `${esperando.length} gastos esperando conexión`}
          </Texto>
          <Texto variante="chico" style={{ color: c.avisoTexto }}>
            Se suben solos cuando vuelva la señal. Tocá para reintentar.
          </Texto>
        </Pressable>
      )}
      {rechazados.map((p) => (
        <View
          key={p.idLocal}
          style={{ backgroundColor: c.errorFondo, borderRadius: 12, padding: 12, gap: 4 }}
        >
          <Texto style={{ color: c.errorTexto, fontWeight: '600' }}>
            No se pudo subir: {p.datos.descripcion} ({formatCurrency(Number(p.datos.monto))})
          </Texto>
          <Texto variante="chico" style={{ color: c.errorTexto }}>
            {p.etiqueta} · {p.error}
          </Texto>
          <Pressable accessibilityRole="button" onPress={() => descartar(p.idLocal)}>
            <Texto
              variante="chico"
              style={{ color: c.errorTexto, textDecorationLine: 'underline' }}
            >
              Descartar
            </Texto>
          </Pressable>
        </View>
      ))}
    </View>
  )
}
