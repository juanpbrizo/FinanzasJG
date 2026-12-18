import { useState } from 'react'
import { FlatList, TextInput, View } from 'react-native'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import { LIMITE_RESULTADOS } from '@finanzasjg/core/movimientos/api'
import { useBuscarMovimientos, useDebounce } from '@finanzasjg/core/movimientos/hooks'
import { Chips } from '../../componentes/Chips'
import { Cargando, Pantalla, Texto, estilosCampo } from '../../componentes/ui'
import { useColores } from '../../lib/tema'

const MEDIOS = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'efectivo', etiqueta: 'Efectivo' },
  { valor: 'debito', etiqueta: 'Débito' },
  { valor: 'credito', etiqueta: 'Crédito' },
  { valor: 'transferencia', etiqueta: 'Transferencia' },
]

export default function PantallaMovimientos() {
  const c = useColores()
  const [texto, setTexto] = useState('')
  const [medioPago, setMedioPago] = useState('')
  const textoEstable = useDebounce(texto)
  const { data, isLoading, error } = useBuscarMovimientos({ texto: textoEstable, medioPago })

  return (
    <Pantalla>
      <View style={{ gap: 12, paddingVertical: 12 }}>
        <Texto variante="titulo">Movimientos</Texto>
        <TextInput
          accessibilityLabel="Buscar por descripción"
          value={texto}
          onChangeText={setTexto}
          placeholder="Buscar por descripción"
          placeholderTextColor={c.textoTenue}
          clearButtonMode="while-editing"
          style={estilosCampo(c)}
        />
        <Chips
          etiquetaAccesible="Medio de pago"
          opciones={MEDIOS}
          valor={medioPago}
          onCambio={setMedioPago}
        />
        {data && (
          <Texto variante="chico" tenue>
            {data.total > data.filas.length
              ? `Mostrando los ${LIMITE_RESULTADOS} más recientes de ${data.total}`
              : `${data.total} movimientos`}
          </Texto>
        )}
      </View>

      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <FlatList
          data={data?.filas ?? []}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: c.borde }} />}
          ListEmptyComponent={<Texto tenue>No hay movimientos con esos filtros.</Texto>}
          renderItem={({ item }) => (
            <View style={{ flexDirection: 'row', paddingVertical: 10, gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Texto numberOfLines={1}>
                  {item.descripcion}
                  {item.cuota ? ` (${item.cuota})` : ''}
                </Texto>
                <Texto variante="chico" tenue numberOfLines={1}>
                  {formatDate(item.fecha)} · {item.fondo} › {item.categoria}
                </Texto>
              </View>
              <Texto style={{ fontWeight: '600' }}>{formatCurrency(item.monto)}</Texto>
            </View>
          )}
        />
      )}
    </Pantalla>
  )
}
