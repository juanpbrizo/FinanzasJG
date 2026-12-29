import { useState, type ReactNode } from 'react'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import { formatEnMoneda, type Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useFondosPlantilla } from '@finanzasjg/core/presupuesto/hooks'
import {
  montoVigente,
  proximoCambio,
  type MedioServicio,
  type Servicio,
} from '@finanzasjg/core/servicios/calcular'
import {
  useActualizarServicio,
  useCrearServicio,
  useEliminarServicio,
  usePausarServicio,
  useServicios,
} from '@finanzasjg/core/servicios/hooks'
import type { MedioPago } from '@finanzasjg/core/tipos'
import { useAviso } from '../componentes/Aviso'
import { Chips } from '../componentes/Chips'
import { CampoTexto, Formulario, MensajeError } from '../componentes/Formulario'
import { FormularioSuscripcion } from '../componentes/FormularioSuscripcion'
import { MontoServicio, SelectorDesde } from '../componentes/MontoServicio'
import { SelectorCategoria } from '../componentes/SelectorCategoria'
import { Boton, Campo, Cargando, FilaAccion, Interruptor, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { MEDIOS_PAGO } from '../lib/medios'
import { leerMonto } from '../lib/monto'

/** Alta de cualquier servicio, y edición de los que no van a la tarjeta. */
export default function PantallaServicio() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { session } = useAuth()
  const { data: servicios, isLoading } = useServicios()
  const original = id ? servicios?.find((s) => s.id === id) : undefined
  const [medioElegido, setMedio] = useState<MedioPago | null>(null)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />
  if (id && !original)
    return (
      <Texto tenue style={{ padding: 16 }}>
        No se encontró el servicio.
      </Texto>
    )

  const medio = medioElegido ?? original?.medioPago ?? 'transferencia'
  const selector = (
    <Campo etiqueta="¿Cómo se paga?">
      <Chips
        etiquetaAccesible="Cómo se paga"
        opciones={MEDIOS_PAGO.filter((m) => m.valor !== 'credito' || !original)}
        valor={medio}
        onCambio={(v) => setMedio(v as MedioPago)}
      />
    </Campo>
  )
  return (
    <>
      <Stack.Screen options={{ title: original ? 'Editar servicio' : 'Nuevo servicio' }} />
      {medio === 'credito' ? (
        <FormularioSuscripcion cabecera={selector} />
      ) : (
        <FormularioServicio original={original} medio={medio} selector={selector} />
      )}
    </>
  )
}

function FormularioServicio({
  original,
  medio,
  selector,
}: {
  original?: Servicio
  medio: MedioServicio
  selector: ReactNode
}) {
  const { data: cuentas } = useSaldosCuentas()
  const { data: plantilla } = useFondosPlantilla()
  const crear = useCrearServicio()
  const actualizar = useActualizarServicio()
  const pausar = usePausarServicio()
  const eliminar = useEliminarServicio()
  const avisar = useAviso()

  const [nombre, setNombre] = useState(original?.nombre ?? '')
  const [monto, setMonto] = useState('')
  const [moneda, setMoneda] = useState<Moneda>('ARS')
  const [desde, setDesde] = useState(periodoActual())
  const [dia, setDia] = useState(String(original?.dia ?? 1))
  const [cuentaId, setCuentaId] = useState(original?.cuentaId ?? '')
  const [conFondo, setConFondo] = useState(Boolean(original?.categoriaId))
  const [categoriaId, setCategoriaId] = useState(original?.categoriaId ?? '')
  const [activo, setActivo] = useState(original?.activo ?? true)
  const [error, setError] = useState<string | null>(null)
  const ocupado = crear.isPending || actualizar.isPending || pausar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    if (conFondo && !categoriaId) return setError('Elegí el fondo y la categoría.')
    const datos = {
      nombre,
      dia: Number(dia),
      medioPago: medio,
      cuentaId: cuentaId || null,
      categoriaId: conFondo ? categoriaId : null,
    }
    try {
      if (original) {
        await actualizar.mutateAsync({ id: original.id, datos })
        if (activo !== original.activo) await pausar.mutateAsync({ id: original.id, activo })
      } else await crear.mutateAsync({ ...datos, monto: leerMonto(monto), moneda, desde })
      router.back()
      avisar(original ? 'Cambios guardados' : 'Servicio creado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!original) return
    const ok = await confirmar(
      `Eliminar ${original.nombre}`,
      'Deja de descontarse. Los cobros que ya hiciste quedan como están.',
      'Eliminar',
    )
    if (!ok) return
    try {
      await eliminar.mutateAsync(original.id)
      router.back()
      avisar('Servicio eliminado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const vigente = original && montoVigente(original, periodoActual())
  const cambio = original && proximoCambio(original, periodoActual())
  const cuentasVisibles = (cuentas ?? []).filter((c) => c.activa || c.id === cuentaId)

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={ocupado ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear servicio'}
            desactivado={ocupado}
            onPress={guardar}
          />
        </>
      }
    >
      {original ? (
        <Tarjeta style={{ paddingVertical: 4 }}>
          <FilaAccion
            icono="trending-up-outline"
            titulo={
              vigente
                ? `${formatEnMoneda(vigente.moneda, vigente.monto)} por mes`
                : 'Todavía no empezó'
            }
            detalle={
              cambio
                ? `${formatEnMoneda(cambio.moneda, cambio.monto)} desde ${formatMonthLabel(cambio.desde)}`
                : 'Cambiar el monto y ver el historial'
            }
            onPress={() =>
              router.push({ pathname: '/servicio-monto', params: { id: original.id } })
            }
          />
        </Tarjeta>
      ) : (
        <MontoServicio monto={monto} setMonto={setMonto} moneda={moneda} setMoneda={setMoneda} />
      )}
      <CampoTexto
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        placeholder="Alquiler, luz, expensas…"
      />
      {selector}
      {!original && (
        <SelectorDesde
          desde={desde}
          onCambio={setDesde}
          ayuda="Se descuenta al armar cada mes. Si el mes ya está armado, se descuenta ahora."
        />
      )}
      <CampoTexto
        etiqueta="Día en que se paga"
        value={dia}
        onChangeText={setDia}
        keyboardType="number-pad"
        placeholder="1"
      />
      {cuentasVisibles.length > 0 && (
        <Campo etiqueta="¿De qué cuenta sale? (opcional)">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={[
              { valor: '', etiqueta: 'Sin cuenta' },
              ...cuentasVisibles.map((c) => ({ valor: c.id, etiqueta: c.nombre })),
            ]}
            valor={cuentaId}
            onCambio={setCuentaId}
          />
        </Campo>
      )}
      {!!plantilla?.length && (
        <>
          <Interruptor
            titulo="Descontarlo de un fondo"
            detalle={
              conFondo
                ? 'Usa parte del presupuesto de ese fondo.'
                : 'Si no, baja lo que tenés sin asignar y se ve en «Servicios fijos».'
            }
            valor={conFondo}
            onCambio={setConFondo}
          />
          {conFondo && <SelectorCategoria categoriaId={categoriaId} onCambio={setCategoriaId} />}
        </>
      )}
      {original && (
        <>
          <Interruptor
            titulo="Activo"
            detalle="Apagalo para que no se descuente en los próximos meses."
            valor={activo}
            onCambio={setActivo}
          />
          <Texto variante="chico" tenue>
            Estos cambios valen para los próximos cobros. El de este mes se corrige tocándolo en
            Movimientos.
          </Texto>
          <Boton
            titulo="Eliminar servicio"
            icono="trash-outline"
            variante="peligro"
            desactivado={ocupado}
            onPress={borrar}
          />
        </>
      )}
    </Formulario>
  )
}
