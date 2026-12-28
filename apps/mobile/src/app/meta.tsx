import { useState } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import type { MetaAhorro } from '@finanzasjg/core/metas/api'
import { useGuardarMeta, useMetas } from '@finanzasjg/core/metas/hooks'
import { CampoMes } from '../componentes/CampoFecha'
import { CampoMonto, Formulario, MensajeError, MontoPrincipal } from '../componentes/Formulario'
import { useAviso } from '../componentes/Aviso'
import { Boton, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto, montoParaEditar } from '../lib/monto'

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
  const avisar = useAviso()
  const [objetivo, setObjetivo] = useState(montoParaEditar(meta.objetivo))
  const [mes, setMes] = useState(meta.fecha ? meta.fecha.slice(0, 7) : '')
  const [inicial, setInicial] = useState(montoParaEditar(meta.inicial))
  const [error, setError] = useState<string | null>(null)

  const enviar = async (quitar = false) => {
    setError(null)
    try {
      await guardar.mutateAsync({
        plantillaId: meta.plantillaId,
        meta: quitar
          ? { objetivo: null, fecha: null, inicial: 0 }
          : {
              objetivo: leerMonto(objetivo),
              fecha: mes ? `${mes}-01` : null,
              inicial: inicial.trim() ? leerMonto(inicial) : 0,
            },
      })
      router.back()
      avisar(quitar ? 'Meta quitada' : 'Meta guardada')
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
            titulo={guardar.isPending ? 'Guardando…' : 'Guardar meta'}
            desactivado={guardar.isPending}
            onPress={() => enviar()}
          />
        </>
      }
    >
      <MontoPrincipal
        etiqueta="¿Cuánto querés juntar?"
        value={objetivo}
        onChangeText={setObjetivo}
        placeholder="0,00"
      />
      <CampoMes etiqueta="¿Para cuándo?" value={mes} onChange={setMes} />
      <CampoMonto
        etiqueta="Lo que ya tenías ahorrado antes de usar la app"
        value={inicial}
        onChangeText={setInicial}
        placeholder="0,00"
      />
      {meta.objetivo != null && (
        <Boton
          titulo="Quitar meta"
          icono="trash-outline"
          variante="peligro"
          onPress={() => enviar(true)}
        />
      )}
    </Formulario>
  )
}
