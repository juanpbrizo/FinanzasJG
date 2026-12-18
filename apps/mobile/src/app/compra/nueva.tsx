import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, formatMonthLabel, hoyLocal, toPeriodo } from '@finanzasjg/core/formatters'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import {
  calcularPrimerPeriodoImpacto,
  generarPeriodosCuotas,
} from '@finanzasjg/core/tarjetas/calcularImpacto'
import { useRegistrarCompraCuotas, useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { Chips } from '../../componentes/Chips'
import { SelectorCategoria } from '../../componentes/SelectorCategoria'
import { CampoTexto, Formulario, MensajeError } from '../../componentes/Formulario'
import { Boton, Campo, Cargando, Tarjeta, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { leerMonto } from '../../lib/monto'
import { useColores } from '../../lib/tema'

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Registrar una compra con tarjeta en N cuotas. */
export default function PantallaNuevaCompra() {
  const c = useColores()
  const params = useLocalSearchParams<{ tarjeta?: string }>()
  const { session } = useAuth()
  const { data: tarjetas, isLoading } = useTarjetas()
  const { data: plantilla } = useFondosPlantilla()
  const registrar = useRegistrarCompraCuotas()

  const [tarjetaId, setTarjetaId] = useState(params.tarjeta ?? '')
  const [descripcion, setDescripcion] = useState('')
  const [montoTotal, setMontoTotal] = useState('')
  const [cuotas, setCuotas] = useState('')
  const [fechaCompra, setFechaCompra] = useState(hoyLocal())
  // Meses de diferencia con el primer vencimiento sugerido (se puede correr a mano).
  const [corrimiento, setCorrimiento] = useState(0)
  const [categoriaId, setCategoriaId] = useState('')
  const [variable, setVariable] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const activas = (tarjetas ?? []).filter((t) => t.activa)
  const tarjeta = activas.find((t) => t.id === tarjetaId)
  const total = leerMonto(montoTotal)
  const cantidad = parseInt(cuotas, 10)

  // Primer vencimiento sugerido segun el cierre de la tarjeta.
  let primerPeriodo: Date | null = null
  if (tarjeta && /^\d{4}-\d{2}-\d{2}$/.test(fechaCompra)) {
    try {
      const sugerido = calcularPrimerPeriodoImpacto(
        fechaCompra,
        tarjeta.dia_cierre,
        tarjeta.mes_impacto_offset,
      )
      primerPeriodo = new Date(sugerido.getFullYear(), sugerido.getMonth() + corrimiento, 1)
    } catch {
      primerPeriodo = null
    }
  }
  const periodos =
    primerPeriodo && cantidad > 0 && total > 0 ? generarPeriodosCuotas(primerPeriodo, cantidad) : []

  const guardar = async () => {
    setError(null)
    if (!tarjetaId) return setError('Elegí una tarjeta.')
    if (!descripcion.trim()) return setError('Falta la descripción.')
    if (!Number.isFinite(total) || total <= 0) return setError('El monto total debe ser mayor a 0.')
    if (!Number.isInteger(cantidad) || cantidad < 1)
      return setError('La cantidad de cuotas debe ser 1 o más.')
    if (!primerPeriodo) return setError('Revisá la fecha de compra (AAAA-MM-DD).')
    if (!categoriaId) {
      return setError(
        plantilla?.length
          ? 'Elegí el fondo y la categoría donde se imputan las cuotas.'
          : 'No hay fondos en tu plantilla: creá uno desde Ajustes › Plantilla.',
      )
    }
    try {
      await registrar.mutateAsync({
        tarjeta_id: tarjetaId,
        descripcion: descripcion.trim(),
        monto_total: total,
        cantidad_cuotas: cantidad,
        fecha_compra: fechaCompra,
        primer_periodo_impacto: toPeriodo(primerPeriodo),
        categoria_plantilla_id: categoriaId,
        es_monto_variable: variable,
      })
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (!activas.length) {
    return (
      <Formulario>
        <Texto tenue>Primero creá una tarjeta.</Texto>
        <Boton titulo="Nueva tarjeta" onPress={() => router.replace('/tarjeta/editar')} />
      </Formulario>
    )
  }

  return (
    <Formulario>
      <Campo etiqueta="Tarjeta">
        <Chips
          etiquetaAccesible="Tarjeta"
          opciones={activas.map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
          valor={tarjetaId}
          onCambio={(v) => {
            setTarjetaId(v)
            setCorrimiento(0)
          }}
        />
      </Campo>
      <CampoTexto
        etiqueta="Descripción"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder="Heladera, notebook…"
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 2 }}>
          <CampoTexto
            etiqueta="Monto total"
            value={montoTotal}
            onChangeText={setMontoTotal}
            keyboardType="decimal-pad"
            placeholder="0,00"
          />
        </View>
        <View style={{ flex: 1 }}>
          <CampoTexto
            etiqueta="Cuotas"
            value={cuotas}
            onChangeText={setCuotas}
            keyboardType="number-pad"
            placeholder="12"
          />
        </View>
      </View>
      <CampoTexto
        etiqueta="Fecha de compra (AAAA-MM-DD)"
        value={fechaCompra}
        onChangeText={(v) => {
          setFechaCompra(v)
          setCorrimiento(0)
        }}
        keyboardType="numbers-and-punctuation"
      />
      {primerPeriodo && (
        <Campo etiqueta="Primer vencimiento">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Pressable
              accessibilityLabel="Un mes antes"
              hitSlop={10}
              onPress={() => setCorrimiento((n) => n - 1)}
            >
              <Ionicons name="remove-circle-outline" size={28} color={c.texto} />
            </Pressable>
            <Texto style={{ flex: 1, textAlign: 'center', fontWeight: '600' }}>
              {mayuscula(formatMonthLabel(primerPeriodo))}
            </Texto>
            <Pressable
              accessibilityLabel="Un mes después"
              hitSlop={10}
              onPress={() => setCorrimiento((n) => n + 1)}
            >
              <Ionicons name="add-circle-outline" size={28} color={c.texto} />
            </Pressable>
          </View>
        </Campo>
      )}
      <SelectorCategoria categoriaId={categoriaId} onCambio={setCategoriaId} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Texto>Monto variable</Texto>
          <Texto variante="chico" tenue>
            Para compras en dólares o con cuotas que cambian: después ajustás cada una.
          </Texto>
        </View>
        <Switch accessibilityLabel="Monto variable" value={variable} onValueChange={setVariable} />
      </View>
      {periodos.length > 0 && (
        <Tarjeta>
          <Texto variante="chico" tenue>
            {cantidad} cuotas de {formatCurrency(total / cantidad)}
          </Texto>
          <Texto variante="chico" tenue>
            De {formatMonthLabel(periodos[0])} a {formatMonthLabel(periodos[periodos.length - 1])}
          </Texto>
        </Tarjeta>
      )}
      <MensajeError>{error}</MensajeError>
      <Boton
        titulo={registrar.isPending ? 'Registrando…' : 'Registrar compra'}
        desactivado={registrar.isPending}
        onPress={guardar}
      />
    </Formulario>
  )
}
