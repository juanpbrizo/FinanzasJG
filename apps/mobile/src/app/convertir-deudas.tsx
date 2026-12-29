import { useState } from 'react'
import { Redirect, router } from 'expo-router'
import type { FondoDeudaPorConvertir } from '@finanzasjg/core/deudas/api'
import { armarConversion } from '@finanzasjg/core/deudas/calcular'
import {
  useConvertirFondosDeuda,
  useFondosDeudaPorConvertir,
  useSimularConversionDeuda,
} from '@finanzasjg/core/deudas/hooks'
import { formatCurrency, formatMonthLabel } from '@finanzasjg/core/formatters'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { useAviso } from '../componentes/Aviso'
import { CamposDeuda, type DebeHoy } from '../componentes/CamposDeuda'
import { CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { Segmentado } from '../componentes/Segmentado'
import { Boton, Cargando, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'

/** Pasa los fondos de deuda a la sección Deudas, confirmando cuánto se debe. */
export default function PantallaConvertirDeudas() {
  const { session } = useAuth()
  const { data: fondos, isLoading } = useFondosDeudaPorConvertir()
  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (!fondos?.length) {
    return (
      <Formulario>
        <Texto tenue>No quedan fondos de deuda para pasar.</Texto>
      </Formulario>
    )
  }
  return (
    <FormularioConversion
      key={fondos.map((f) => `${f.plantilla_id}:${f.sin_gastar}`).join()}
      fondos={fondos}
    />
  )
}

const VACIA: DebeHoy = { moneda: 'ARS', monto: '' }
const leer = (nombre: string, debe: DebeHoy) => ({
  nombre,
  moneda: debe.moneda,
  monto: leerMonto(debe.monto),
})

function FormularioConversion({ fondos }: { fondos: FondoDeudaPorConvertir[] }) {
  const sinFondos = useSinFondos()
  const simular = useSimularConversionDeuda()
  const convertir = useConvertirFondosDeuda()
  const avisar = useAviso()
  const [modo, setModo] = useState<'separadas' | 'juntas'>('separadas')
  const [nombre, setNombre] = useState('Mis deudas')
  const [unida, setUnida] = useState(VACIA)
  const [porFondo, setPorFondo] = useState<Record<string, DebeHoy>>({})
  const alCambiar =
    <T,>(poner: (v: T) => void) =>
    (v: T) => {
      poner(v)
      simular.reset()
      convertir.reset()
    }

  const elegidas = armarConversion(
    fondos,
    Object.fromEntries(
      fondos.map((f) => [f.plantilla_id, leer(f.nombre, porFondo[f.plantilla_id] ?? VACIA)]),
    ),
    modo === 'juntas' ? leer(nombre, unida) : null,
  )
  const conCargos = fondos.filter((f) => f.cargos.length > 0)
  const vista = simular.data
  const error = simular.error ?? convertir.error

  const guardar = async () => {
    try {
      await convertir.mutateAsync(elegidas)
      router.dismissTo({ pathname: '/cuentas', params: { seccion: 'deudas' } })
      avisar('Listo, tus deudas ya están en su sección')
    } catch {
      // Se muestra arriba del botón.
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error?.message}</MensajeError>
          {vista ? (
            <Boton
              titulo={convertir.isPending ? 'Guardando…' : 'Pasar a Deudas'}
              desactivado={convertir.isPending}
              onPress={() => void guardar()}
            />
          ) : (
            <Boton
              titulo={simular.isPending ? 'Calculando…' : 'Ver cómo queda'}
              desactivado={simular.isPending || conCargos.length > 0}
              onPress={() => simular.mutate(elegidas)}
            />
          )}
        </>
      }
    >
      <Texto tenue>
        Las deudas ya no son un fondo del mes. Poné cuánto debés hoy; si ya está paga o ya la
        cargaste, poné 0. No se borra nada: los gastos y los meses anteriores quedan como están.
      </Texto>
      {conCargos.map((f) => (
        <MensajeError key={f.plantilla_id}>
          {`${f.cargos.join(', ')} se cobra de ${f.nombre}. Cambiale la categoría antes de pasarlo.`}
        </MensajeError>
      ))}
      {vista && (
        <Tarjeta>
          <Texto variante="subtitulo">
            Así queda{vista.periodo ? ` ${formatMonthLabel(vista.periodo)}` : ''}
          </Texto>
          {sinFondos ? (
            <Texto>Tu plata disponible no cambia.</Texto>
          ) : (
            <>
              <Texto style={{ fontWeight: '700' }}>
                Sin asignar: {formatCurrency(vista.sin_asignar_antes)} →{' '}
                {formatCurrency(vista.sin_asignar_despues)}
              </Texto>
              <Texto variante="chico" tenue>
                Lo que esos fondos tenían sin gastar queda sin asignar: desde ahí lo podés abonar.
              </Texto>
            </>
          )}
        </Tarjeta>
      )}
      {fondos.length > 1 && (
        <Segmentado
          etiquetaAccesible="Cómo cargarlas"
          opciones={[
            { valor: 'separadas', etiqueta: 'Una por fondo' },
            { valor: 'juntas', etiqueta: 'Una sola' },
          ]}
          valor={modo}
          onCambio={alCambiar(setModo)}
        />
      )}
      {modo === 'juntas' ? (
        <Tarjeta style={{ gap: 14 }}>
          <Texto tenue>Junta {fondos.map((f) => f.nombre).join(', ')}.</Texto>
          <CampoTexto
            etiqueta="Nombre de la deuda"
            value={nombre}
            onChangeText={alCambiar(setNombre)}
          />
          <CamposDeuda valor={unida} onCambio={alCambiar(setUnida)} />
        </Tarjeta>
      ) : (
        fondos.map((f) => (
          <Tarjeta key={f.plantilla_id} style={{ gap: 14 }}>
            <Texto variante="subtitulo">{f.nombre}</Texto>
            <CamposDeuda
              valor={porFondo[f.plantilla_id] ?? VACIA}
              onCambio={alCambiar((v: DebeHoy) =>
                setPorFondo((p) => ({ ...p, [f.plantilla_id]: v })),
              )}
            />
          </Tarjeta>
        ))
      )}
    </Formulario>
  )
}
