import { useState } from 'react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { FlatList, TextInput, View } from 'react-native'
import { formatCurrency, formatDate } from '@finanzasjg/core/formatters'
import { LIMITE_RESULTADOS } from '@finanzasjg/core/movimientos/api'
import { useBuscarMovimientos, useDebounce } from '@finanzasjg/core/movimientos/hooks'
import { Chips } from '../../componentes/Chips'
import { Cargando, Encabezado, FilaLista, Pantalla, Separador, Texto } from '../../componentes/ui'
import { useIdentidadFondo } from '../../lib/identidad'
import { MEDIOS_PAGO } from '../../lib/medios'
import { fuente, sombraSuave, useColores } from '../../lib/tema'

const MEDIOS = [{ valor: '', etiqueta: 'Todos' }, ...MEDIOS_PAGO]

export default function PantallaMovimientos() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const [texto, setTexto] = useState('')
  const [medioPago, setMedioPago] = useState('')
  const textoEstable = useDebounce(texto)
  const { data, isLoading, error } = useBuscarMovimientos({ texto: textoEstable, medioPago })

  return (
    <Pantalla>
      <Encabezado titulo="Movimientos" />
      <View style={{ gap: 12, paddingBottom: 12 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            height: 50,
            paddingHorizontal: 14,
            borderRadius: 16,
            backgroundColor: c.tarjeta,
          }}
        >
          <Ionicons name="search" size={20} color={c.textoTenue} />
          <TextInput
            accessibilityLabel="Buscar por descripción"
            value={texto}
            onChangeText={setTexto}
            placeholder="Buscar por descripción"
            placeholderTextColor={c.textoTenue}
            clearButtonMode="while-editing"
            style={[{ flex: 1, fontSize: 15, color: c.texto, paddingVertical: 0 }, fuente('500')]}
          />
        </View>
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
          showsVerticalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={[
            {
              backgroundColor: c.tarjeta,
              borderRadius: 22,
              paddingHorizontal: 16,
              paddingVertical: 4,
              marginBottom: 24,
            },
            sombraSuave(c),
          ]}
          ItemSeparatorComponent={Separador}
          ListEmptyComponent={
            <Texto tenue style={{ paddingVertical: 20, textAlign: 'center' }}>
              No hay movimientos con esos filtros.
            </Texto>
          }
          renderItem={({ item }) => (
            <FilaLista
              identidad={identidad(item.fondo ?? '')}
              titulo={`${item.descripcion}${item.cuota ? ` (${item.cuota})` : ''}`}
              detalle={`${formatDate(item.fecha)} · ${item.fondo} › ${item.categoria}${
                item.enDolares ? ` · ${item.enDolares}` : ''
              }`}
              monto={formatCurrency(item.monto)}
            />
          )}
        />
      )}
    </Pantalla>
  )
}
