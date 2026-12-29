import { useState } from 'react'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { useAjustarInversion, useInversiones } from '@finanzasjg/core/inversiones/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../../componentes/Aviso'
import { CampoFecha } from '../../componentes/CampoFecha'
import { CampoTexto, Formulario, MensajeError, MontoPrincipal } from '../../componentes/Formulario'
import { Boton, Cargando, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { leerMonto } from '../../lib/monto'
import { volver } from '../../lib/volver'

/** La persona dice cuánto tiene hoy; con eso se calcula lo que rindió de verdad. */
export default function PantallaAjustarInversion() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: inversiones, isLoading } = useInversiones()
  const ajustar = useAjustarInversion()
  const avisar = useAviso()
  const [capital, setCapital] = useState('')
  const [fecha, setFecha] = useState(hoyLocal())
  const [nota, setNota] = useState('')

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const inversion = inversiones?.find((i) => i.id === id)
  if (!inversion) return <Texto style={{ padding: 16 }}>No se encontró la inversión.</Texto>

  const guardar = () =>
    ajustar.mutate(
      { inversionId: inversion.id, capital: leerMonto(capital), fecha, nota },
      {
        onSuccess: () => {
          volver()
          avisar('Capital ajustado')
        },
      },
    )

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{ajustar.error?.message}</MensajeError>
          <Boton
            titulo={ajustar.isPending ? 'Guardando…' : 'Guardar ajuste'}
            desactivado={ajustar.isPending}
            onPress={guardar}
          />
        </>
      }
    >
      <MontoPrincipal
        etiqueta={`¿Cuánto tenés en ${inversion.nombre}?${inversion.moneda === 'USD' ? ' (USD)' : ''}`}
        value={capital}
        onChangeText={setCapital}
        placeholder="0"
        autoFocus
      />
      <Texto tenue>
        La app tiene anotados {formatEnMoneda(inversion.moneda, inversion.capital)}. Escribí cuánto
        hay de verdad, contando todo lo que ya pusiste y retiraste. No mueve plata del mes.
      </Texto>
      <CampoFecha value={fecha} onChange={setFecha} />
      <CampoTexto etiqueta="Nota (opcional)" value={nota} onChangeText={setNota} />
    </Formulario>
  )
}
