import { Pressable, View, useColorScheme } from 'react-native'
import { router } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { detalleMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useIngresos } from '@finanzasjg/core/presupuesto/hooks'
import { fechaCercana } from '../lib/fechas'
import { identidadIngreso } from '../lib/identidad'
import { useColores } from '../lib/tema'
import { FilaLista, Separador, Tarjeta, Texto } from './ui'

/** Ingresos del mes, con acceso a cargar, editar y borrar. */
export function IngresosDelMes({
  periodo,
  periodoId,
  cerrado,
}: {
  periodo: string
  periodoId: string
  cerrado: boolean
}) {
  const c = useColores()
  const { data: ingresos } = useIngresos(periodoId)

  const identidad = identidadIngreso(useColorScheme() === 'dark')

  return (
    <Tarjeta style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Texto variante="subtitulo">Ingresos</Texto>
        {!cerrado && (
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => router.push({ pathname: '/ingreso', params: { periodo } })}
          >
            <Texto style={{ color: c.okTexto, fontWeight: '700', fontSize: 14 }}>+ Agregar</Texto>
          </Pressable>
        )}
      </View>
      {!ingresos?.length && (
        <Texto variante="chico" tenue>
          Todavía no cargaste ingresos este mes.
        </Texto>
      )}
      {(ingresos ?? []).map((ing, i) => (
        <View key={ing.id}>
          {i > 0 && <Separador />}
          <FilaLista
            identidad={identidad}
            titulo={ing.descripcion}
            detalle={[fechaCercana(ing.fecha), ing.es_fijo ? 'fijo' : 'extra', detalleMoneda(ing)]
              .filter(Boolean)
              .join(' · ')}
            monto={formatCurrency(ing.monto)}
            accessibilityHint="Editar o borrar el ingreso"
            onPress={() => router.push({ pathname: '/ingreso', params: { periodo, id: ing.id } })}
          />
        </View>
      ))}
    </Tarjeta>
  )
}
