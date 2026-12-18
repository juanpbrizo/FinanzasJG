import { useEffect, useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, TextInput } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import { validarGasto, type DatosGasto } from '@finanzasjg/core/presupuesto/api'
import { useCrearGasto, useFondosMensuales, usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import type { MedioPago } from '@finanzasjg/core/tipos'
import { resolverUltimoGasto } from '@finanzasjg/core/ultimoGasto'
import { Chips } from '../componentes/Chips'
import { Boton, Campo, Cargando, Texto, estilosCampo } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { avisarSiCruzaUmbral } from '../lib/avisos'
import { esErrorDeRed } from '../lib/cola'
import { leerMonto } from '../lib/monto'
import { usePendientes } from '../lib/pendientes'
import { guardarUltimoGasto, leerUltimoGasto } from '../lib/ultimoGasto'
import { useColores } from '../lib/tema'

const MEDIOS: { valor: MedioPago; etiqueta: string }[] = [
  { valor: 'efectivo', etiqueta: 'Efectivo' },
  { valor: 'debito', etiqueta: 'Débito' },
  { valor: 'credito', etiqueta: 'Crédito' },
  { valor: 'transferencia', etiqueta: 'Transferencia' },
]

export default function CargarGasto() {
  const c = useColores()
  const params = useLocalSearchParams<{ periodo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)
  const crearGasto = useCrearGasto()
  const { session } = useAuth()
  const { agregar } = usePendientes()

  const [fondoId, setFondoId] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [medioPago, setMedioPago] = useState<MedioPago>('efectivo')
  const [monto, setMonto] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [fecha, setFecha] = useState(hoyLocal())
  const [error, setError] = useState<string | null>(null)

  // Arranca con el fondo, la categoria y el medio de pago de la ultima vez.
  useEffect(() => {
    if (!fondos?.length) return
    let vigente = true
    leerUltimoGasto().then((ultimo) => {
      if (!vigente) return
      const previo = resolverUltimoGasto(fondos, ultimo)
      setFondoId((actual) => actual || previo.fondo_id)
      setCategoriaId((actual) => actual || previo.categoria_mensual_id)
      setMedioPago(previo.medio_pago as MedioPago)
    })
    return () => {
      vigente = false
    }
  }, [fondos])

  const fondo = useMemo(() => fondos?.find((f) => f.id === fondoId), [fondos, fondoId])
  const categorias = fondo?.categorias_mensuales ?? []

  const recordarSeleccion = async () => {
    const categoria = categorias.find((cat) => cat.id === categoriaId)
    if (fondo && categoria) {
      await guardarUltimoGasto({
        fondoNombre: fondo.nombre,
        categoriaNombre: categoria.nombre,
        medioPago,
      })
    }
  }

  const guardar = async () => {
    setError(null)
    const datos: DatosGasto = {
      categoria_mensual_id: categoriaId,
      descripcion,
      monto: leerMonto(monto),
      fecha_transaccion: fecha,
      medio_pago: medioPago,
    }
    try {
      // Se valida antes para no guardar sin conexion un gasto que despues se rechace.
      const montoValido = validarGasto(datos)
      try {
        await crearGasto.mutateAsync(datos)
      } catch (e) {
        if (!esErrorDeRed(e)) throw e
        // N4: sin conexion queda guardado y se sube solo al volver la red.
        const categoria = categorias.find((cat) => cat.id === categoriaId)
        await agregar(datos, `${fondo?.nombre ?? ''} › ${categoria?.nombre ?? ''}`)
        await recordarSeleccion()
        router.back()
        return
      }
      await recordarSeleccion()
      router.back()
      // N1: el aviso usa el fondo como estaba antes de este gasto.
      avisarSiCruzaUmbral(fondo, montoValido).catch(() => undefined)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (!fondos?.length) {
    return (
      <Texto tenue style={{ padding: 16 }}>
        Este mes no tiene fondos. Armalo desde la pantalla del mes.
      </Texto>
    )
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: c.fondo }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Campo etiqueta="Monto">
          <TextInput
            accessibilityLabel="Monto"
            value={monto}
            onChangeText={setMonto}
            keyboardType="decimal-pad"
            placeholder="0,00"
            placeholderTextColor={c.textoTenue}
            autoFocus
            style={[estilosCampo(c), { fontSize: 28, fontWeight: '600' }]}
          />
        </Campo>
        <Campo etiqueta="Descripción">
          <TextInput
            accessibilityLabel="Descripción"
            value={descripcion}
            onChangeText={setDescripcion}
            placeholder="Supermercado, nafta…"
            placeholderTextColor={c.textoTenue}
            style={estilosCampo(c)}
          />
        </Campo>
        <Campo etiqueta="Fondo">
          <Chips
            etiquetaAccesible="Fondo"
            opciones={fondos.map((f) => ({ valor: f.id, etiqueta: f.nombre }))}
            valor={fondoId}
            onCambio={(id) => {
              setFondoId(id)
              setCategoriaId('')
            }}
          />
        </Campo>
        {fondo && (
          <Campo etiqueta="Categoría">
            {categorias.length ? (
              <Chips
                etiquetaAccesible="Categoría"
                opciones={categorias.map((cat) => ({ valor: cat.id, etiqueta: cat.nombre }))}
                valor={categoriaId}
                onCambio={setCategoriaId}
              />
            ) : (
              <Texto tenue>Este fondo no tiene categorías.</Texto>
            )}
          </Campo>
        )}
        <Campo etiqueta="Medio de pago">
          <Chips
            etiquetaAccesible="Medio de pago"
            opciones={MEDIOS}
            valor={medioPago}
            onCambio={(v) => setMedioPago(v as MedioPago)}
          />
        </Campo>
        <Campo etiqueta="Fecha (AAAA-MM-DD)">
          <TextInput
            accessibilityLabel="Fecha"
            value={fecha}
            onChangeText={setFecha}
            keyboardType="numbers-and-punctuation"
            style={estilosCampo(c)}
          />
        </Campo>
        {error && (
          <Texto
            style={{
              color: c.errorTexto,
              backgroundColor: c.errorFondo,
              padding: 12,
              borderRadius: 8,
            }}
          >
            {error}
          </Texto>
        )}
        <Boton
          titulo={crearGasto.isPending ? 'Guardando…' : 'Guardar gasto'}
          desactivado={crearGasto.isPending}
          onPress={guardar}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
