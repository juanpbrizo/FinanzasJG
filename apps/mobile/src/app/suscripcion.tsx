import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import {
  useActualizarSuscripcion,
  useCrearSuscripcion,
  useEliminarSuscripcion,
  useSuscripciones,
} from '@finanzasjg/core/suscripciones/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { Chips } from '../componentes/Chips'
import { CampoMonto, CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { SelectorCategoria } from '../componentes/SelectorCategoria'
import { useAviso } from '../componentes/Aviso'
import { Boton, Campo, Cargando, Interruptor, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { FRECUENCIAS, MESES } from '../lib/frecuencias'
import { leerMonto, montoParaEditar } from '../lib/monto'

type Suscripcion = NonNullable<ReturnType<typeof useSuscripciones>['data']>[number]

export default function PantallaSuscripcion() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: suscripciones, isLoading } = useSuscripciones()

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = id ? suscripciones?.find((s) => s.id === id) : undefined
  if (id && !original)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró la suscripción.
      </Texto>
    )
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Editar suscripción' : 'Nueva suscripción' }} />
      <FormularioSuscripcion original={original} />
    </>
  )
}

function FormularioSuscripcion({ original }: { original?: Suscripcion }) {
  const { data: tarjetas } = useTarjetas()
  const crear = useCrearSuscripcion()
  const actualizar = useActualizarSuscripcion()
  const eliminar = useEliminarSuscripcion()
  const avisar = useAviso()

  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [monto, setMonto] = useState(montoParaEditar(original?.monto))
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>(original?.moneda === 'USD' ? 'USD' : 'ARS')
  const [tarjetaId, setTarjetaId] = useState(original?.tarjeta_id ?? '')
  const [frecuencia, setFrecuencia] = useState<string>(original?.frecuencia ?? 'MENSUAL')
  const [mesAnual, setMesAnual] = useState(
    original?.mes_cobro_anual ? String(original.mes_cobro_anual) : '',
  )
  const [dia, setDia] = useState(original ? String(original.dia_vencimiento) : '')
  const [categoriaId, setCategoriaId] = useState(original?.categoria_plantilla_id ?? '')
  const [activa, setActiva] = useState(original?.activa ?? true)
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    const datos = {
      nombre,
      monto: leerMonto(monto),
      moneda,
      tarjeta_id: tarjetaId,
      frecuencia,
      mes_cobro_anual: frecuencia === 'ANUAL' ? mesAnual : null,
      dia_vencimiento: dia,
      categoria_plantilla_id: categoriaId,
      activa,
    }
    try {
      if (original) await actualizar.mutateAsync({ suscripcionId: original.id, payload: datos })
      else await crear.mutateAsync(datos)
      router.back()
      avisar('Suscripción guardada')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    if (!(await confirmar('Eliminar suscripción', `¿Eliminar ${original.nombre}?`, 'Eliminar')))
      return
    try {
      await eliminar.mutateAsync(original.id)
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear suscripción'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
      <CampoTexto etiqueta="Nombre" value={nombre} onChangeText={setNombre} placeholder="Netflix" />
      <Campo etiqueta="Moneda">
        <Chips
          etiquetaAccesible="Moneda"
          opciones={[
            { valor: 'ARS', etiqueta: 'Pesos' },
            { valor: 'USD', etiqueta: 'Dólares' },
          ]}
          valor={moneda}
          onCambio={(v) => setMoneda(v as 'ARS' | 'USD')}
        />
      </Campo>
      {moneda === 'USD' && (
        <Texto variante="chico" tenue>
          Cada mes se pasa a pesos con el dólar tarjeta (o el oficial) de Ajustes › Dólar.
        </Texto>
      )}
      <CampoMonto
        etiqueta={moneda === 'USD' ? 'Monto en dólares' : 'Monto'}
        value={monto}
        onChangeText={setMonto}
        placeholder="0,00"
      />
      <Campo etiqueta="Tarjeta">
        <Chips
          etiquetaAccesible="Tarjeta"
          opciones={(tarjetas ?? []).map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
          valor={tarjetaId}
          onCambio={setTarjetaId}
        />
      </Campo>
      <Campo etiqueta="Frecuencia">
        <Chips
          etiquetaAccesible="Frecuencia"
          opciones={FRECUENCIAS}
          valor={frecuencia}
          onCambio={setFrecuencia}
        />
      </Campo>
      {frecuencia === 'ANUAL' && (
        <Campo etiqueta="Mes de cobro">
          <Chips
            etiquetaAccesible="Mes de cobro"
            opciones={MESES}
            valor={mesAnual}
            onCambio={setMesAnual}
          />
        </Campo>
      )}
      <CampoTexto
        etiqueta="Día de vencimiento"
        value={dia}
        onChangeText={setDia}
        keyboardType="number-pad"
        placeholder="10"
      />
      <SelectorCategoria categoriaId={categoriaId} onCambio={setCategoriaId} />
      {original && (
        <Interruptor
          titulo="Activa"
          detalle="Apagala para pausarla sin borrarla."
          valor={activa}
          onCambio={setActiva}
        />
      )}
      {original && (
        <Boton
          titulo="Eliminar suscripción"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
