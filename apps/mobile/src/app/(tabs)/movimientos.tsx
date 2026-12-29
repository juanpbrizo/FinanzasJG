import { useMemo, useState } from 'react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { SectionList, TextInput, View } from 'react-native'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { LIMITE_RESULTADOS } from '@finanzasjg/core/movimientos/api'
import { useBuscarMovimientos, useDebounce } from '@finanzasjg/core/movimientos/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { Chips } from '../../componentes/Chips'
import { router } from 'expo-router'
import {
  Cargando,
  Encabezado,
  FilaLista,
  Pantalla,
  Separador,
  Texto,
  Vacio,
} from '../../componentes/ui'
import { agruparPorDia, tituloDia } from '../../lib/fechas'
import { useIdentidadFondo } from '../../lib/identidad'
import { MEDIOS_PAGO } from '../../lib/medios'
import { sinCentavos } from '../../lib/plata'
import { fuente, useColores } from '../../lib/tema'

const MEDIOS = [{ valor: '', etiqueta: 'Todos' }, ...MEDIOS_PAGO]

export default function PantallaMovimientos() {
  const c = useColores()
  const identidad = useIdentidadFondo()
  const sinFondos = useSinFondos()
  const [texto, setTexto] = useState('')
  const [medioPago, setMedioPago] = useState('')
  const textoEstable = useDebounce(texto)
  const { data, isLoading, error } = useBuscarMovimientos({ texto: textoEstable, medioPago })

  const dias = useMemo(() => agruparPorDia(data?.filas ?? []), [data?.filas])
  const filtrando = !!textoEstable.trim() || !!medioPago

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
          deslizar
          etiquetaAccesible="Medio de pago"
          opciones={MEDIOS}
          valor={medioPago}
          onCambio={setMedioPago}
        />
        {data && data.total > data.filas.length && (
          <Texto variante="chico" tenue>
            Mostrando los {LIMITE_RESULTADOS} más recientes de {data.total}
          </Texto>
        )}
      </View>

      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <SectionList
          sections={dias}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={
            filtrando ? (
              <Vacio
                icono="search-outline"
                titulo="No hay movimientos con esos filtros"
                detalle="Probá con otra palabra o con otro medio de pago."
                accion="Quitar filtros"
                onAccion={() => {
                  setTexto('')
                  setMedioPago('')
                }}
              />
            ) : (
              <Vacio
                icono="receipt-outline"
                titulo="Todavía no hay movimientos"
                detalle="Los gastos que cargues van a aparecer acá, día por día."
                accion="Cargar un gasto"
                onAccion={() => router.push('/cargar')}
              />
            )
          }
          renderSectionHeader={({ section }) => (
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingHorizontal: 4,
                paddingTop: 14,
                paddingBottom: 8,
              }}
            >
              <Texto variante="chico" style={{ fontWeight: '800' }}>
                {tituloDia(section.fecha)}
              </Texto>
              <Texto variante="chico" tenue style={{ fontWeight: '700' }}>
                {sinCentavos(section.total)}
              </Texto>
            </View>
          )}
          renderItem={({ item, index, section }) => {
            const primero = index === 0
            const ultimo = index === section.data.length - 1
            return (
              <View
                style={{
                  backgroundColor: c.tarjeta,
                  paddingHorizontal: 16,
                  borderTopLeftRadius: primero ? 20 : 0,
                  borderTopRightRadius: primero ? 20 : 0,
                  borderBottomLeftRadius: ultimo ? 20 : 0,
                  borderBottomRightRadius: ultimo ? 20 : 0,
                }}
              >
                {!primero && <Separador />}
                <FilaLista
                  identidad={identidad((sinFondos ? item.categoria : item.fondo) ?? '')}
                  titulo={`${item.descripcion}${item.cuota ? ` (${item.cuota})` : ''}`}
                  detalle={`${sinFondos ? item.categoria : `${item.fondo} › ${item.categoria}`}${
                    item.enDolares ? ` · ${item.enDolares}` : ''
                  }`}
                  monto={formatCurrency(item.monto)}
                  accessibilityHint="Ver, editar o borrar el gasto"
                  onPress={() =>
                    router.push({
                      pathname: '/gasto',
                      params: { id: item.id, ...(item.periodo ? { periodo: item.periodo } : {}) },
                    })
                  }
                />
              </View>
            )
          }}
        />
      )}
    </Pantalla>
  )
}
