import { useState } from 'react'
import { Redirect, useLocalSearchParams } from 'expo-router'
import type { Deuda } from '@finanzasjg/core/deudas/calcular'
import { useCorregirDeuda, useDeudas } from '@finanzasjg/core/deudas/hooks'
import { formatEnMoneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../../componentes/Aviso'
import { CampoTexto, Formulario, MensajeError, MontoPrincipal } from '../../componentes/Formulario'
import { Boton, Cargando, Texto } from '../../componentes/ui'
import { useAuth } from '../../lib/auth'
import { leerMonto, montoParaEditar } from '../../lib/monto'
import { volver } from '../../lib/volver'

export default function PantallaCorregirDeuda() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const { data: deudas, isLoading } = useDeudas()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  const deuda = deudas?.find((d) => d.id === id)
  if (!deuda) return <Texto style={{ padding: 16 }}>No se encontró la deuda.</Texto>
  return <FormularioCorregir deuda={deuda} />
}

/** Intereses o refinanciación: cambia lo que se debe sin que sea un pago. */
function FormularioCorregir({ deuda }: { deuda: Deuda }) {
  const corregir = useCorregirDeuda()
  const avisar = useAviso()
  const [saldo, setSaldo] = useState(montoParaEditar(deuda.saldo))
  const [nota, setNota] = useState('')

  const guardar = () =>
    corregir.mutate(
      { id: deuda.id, saldo: leerMonto(saldo), nota },
      {
        onSuccess: () => {
          volver()
          avisar('Saldo corregido')
        },
      },
    )

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{corregir.error?.message ?? null}</MensajeError>
          <Boton
            titulo={corregir.isPending ? 'Guardando…' : 'Guardar saldo'}
            desactivado={corregir.isPending}
            onPress={guardar}
          />
        </>
      }
    >
      <MontoPrincipal
        etiqueta={deuda.moneda === 'USD' ? 'Cuánto debés hoy, en dólares' : 'Cuánto debés hoy'}
        value={saldo}
        onChangeText={setSaldo}
        placeholder="0"
        autoFocus
      />
      <Texto tenue>
        Hoy figura {formatEnMoneda(deuda.moneda, deuda.saldo)}. Usalo si te sumaron intereses o
        refinanciaste. Queda anotado y no mueve plata del mes.
      </Texto>
      <CampoTexto
        etiqueta="Motivo (opcional)"
        value={nota}
        onChangeText={setNota}
        placeholder="Intereses de enero"
      />
    </Formulario>
  )
}
