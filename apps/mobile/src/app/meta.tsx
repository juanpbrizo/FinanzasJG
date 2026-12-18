import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import type { MetaAhorro } from '@finanzasjg/core/metas/api'
import { useGuardarMeta, useMetas } from '@finanzasjg/core/metas/hooks'
import { CampoTexto, Formulario, MensajeError, montoParaEditar } from '../componentes/Formulario'
import { Boton, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

/** F3: definir o quitar la meta de un fondo de ahorro. */
export default function PantallaMeta() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: metas, isLoading } = useMetas()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const meta = metas?.find((m) => m.plantillaId === id)
  if (!meta) return <Texto style={{ padding: 16 }}>No se encontró el fondo.</Texto>
  return (
    <>
      <Stack.Screen options={{ title: `Meta: ${meta.nombre}` }} />
      <FormularioMeta meta={meta} />
    </>
  )
}

function FormularioMeta({ meta }: { meta: MetaAhorro }) {
  const guardar = useGuardarMeta()
  const [objetivo, setObjetivo] = useState(montoParaEditar(meta.objetivo))
  const [mes, setMes] = useState(meta.fecha ? meta.fecha.slice(0, 7) : '')
  const [inicial, setInicial] = useState(montoParaEditar(meta.inicial))
  const [error, setError] = useState<string | null>(null)

  const enviar = async (quitar = false) => {
    setError(null)
    if (!quitar && mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes.trim())) {
      return setError('El mes va como AAAA-MM, por ejemplo 2027-06.')
    }
    try {
      await guardar.mutateAsync({
        plantillaId: meta.plantillaId,
        meta: quitar
          ? { objetivo: null, fecha: null, inicial: 0 }
          : {
              objetivo: leerMonto(objetivo),
              fecha: mes.trim() ? `${mes.trim()}-01` : null,
              inicial: inicial.trim() ? leerMonto(inicial) : 0,
            },
      })
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      <CampoTexto
        etiqueta="Objetivo"
        grande
        value={objetivo}
        onChangeText={setObjetivo}
        keyboardType="decimal-pad"
        placeholder="0,00"
      />
      <CampoTexto
        etiqueta="Para cuándo (AAAA-MM, opcional)"
        value={mes}
        onChangeText={setMes}
        keyboardType="numbers-and-punctuation"
        placeholder="2027-06"
      />
      <CampoTexto
        etiqueta="Lo que ya tenías ahorrado antes de usar la app"
        value={inicial}
        onChangeText={setInicial}
        keyboardType="decimal-pad"
        placeholder="0,00"
      />
      <MensajeError>{error}</MensajeError>
      <Boton
        titulo={guardar.isPending ? 'Guardando…' : 'Guardar meta'}
        desactivado={guardar.isPending}
        onPress={() => enviar()}
      />
      {meta.objetivo != null && (
        <Boton titulo="Quitar meta" secundario onPress={() => enviar(true)} />
      )}
    </Formulario>
  )
}
