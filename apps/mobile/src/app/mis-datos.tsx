import { useState } from 'react'
import { Redirect, router } from 'expo-router'
import { obtenerCopiaCompleta, obtenerFilasParaExportar } from '@finanzasjg/core/cuenta/api'
import { armarCsv } from '@finanzasjg/core/cuenta/csv'
import { hoyLocal } from '@finanzasjg/core/formatters'
import { Formulario, MensajeError } from '../componentes/Formulario'
import { FilaAccion, Separador, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { compartirArchivo } from '../lib/compartir'

/** Llevarse los datos o borrar la cuenta. */
export default function PantallaMisDatos() {
  const { session } = useAuth()
  const [armando, setArmando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!session) return <Redirect href="/login" />

  const exportar = async (armar: () => Promise<void>) => {
    if (armando) return
    setError(null)
    setArmando(true)
    try {
      await armar()
    } catch (e) {
      setError(`No se pudo armar el archivo: ${(e as Error).message}`)
    } finally {
      setArmando(false)
    }
  }

  const planilla = async () => {
    const filas = await obtenerFilasParaExportar()
    if (!filas.length) throw new Error('todavía no cargaste gastos ni ingresos.')
    await compartirArchivo(`movimientos-${hoyLocal()}.csv`, armarCsv(filas), 'text/csv')
  }

  const copia = async () => {
    const datos = { exportado: new Date().toISOString(), ...(await obtenerCopiaCompleta()) }
    await compartirArchivo(
      `copia-completa-${hoyLocal()}.json`,
      JSON.stringify(datos, null, 2),
      'application/json',
    )
  }

  return (
    <Formulario>
      <Texto tenue>Tus datos son tuyos: te los podés llevar o borrar cuando quieras.</Texto>
      <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
        <FilaAccion
          icono="grid-outline"
          titulo="Planilla de gastos e ingresos"
          detalle="Todos los meses, para abrir en Excel"
          onPress={() => exportar(planilla)}
        />
        <Separador />
        <FilaAccion
          icono="archive-outline"
          titulo="Copia completa"
          detalle="Todo lo que guardaste, en un archivo JSON"
          onPress={() => exportar(copia)}
        />
      </Tarjeta>
      {armando && <Texto tenue>Armando el archivo…</Texto>}
      <MensajeError>{error}</MensajeError>
      <Tarjeta style={{ paddingVertical: 4 }}>
        <FilaAccion
          icono="trash-outline"
          titulo="Borrar mi cuenta"
          detalle="Borra la cuenta y todos sus datos"
          onPress={() => router.push('/borrar-cuenta')}
        />
      </Tarjeta>
    </Formulario>
  )
}
