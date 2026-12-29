import { Redirect, useLocalSearchParams } from 'expo-router'
import { useSuscripciones } from '@finanzasjg/core/suscripciones/hooks'
import { FormularioSuscripcion } from '../componentes/FormularioSuscripcion'
import { Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'

/** Editar una suscripción. Las nuevas se crean desde /servicio. */
export default function PantallaSuscripcion() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: suscripciones, isLoading } = useSuscripciones()

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const original = suscripciones?.find((s) => s.id === id)
  if (!original)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró la suscripción.
      </Texto>
    )
  return <FormularioSuscripcion original={original} />
}
