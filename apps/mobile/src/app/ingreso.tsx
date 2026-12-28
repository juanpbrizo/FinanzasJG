import { useState, type ReactNode } from 'react'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import {
  useActualizarIngreso,
  useCrearIngreso,
  useEliminarIngreso,
  useIngresos,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { useAviso } from '../componentes/Aviso'
import { CampoFecha } from '../componentes/CampoFecha'
import { CampoTexto, Formulario, MensajeError, MontoPrincipal } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Interruptor, Texto } from '../componentes/ui'
import { Chips } from '../componentes/Chips'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { leerMonto, montoParaEditar } from '../lib/monto'
import { volver } from '../lib/volver'

/** Cargar un ingreso del mes, o editarlo/borrarlo si llega `id`. */
export default function PantallaIngreso({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{ periodo?: string; id?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const editando = !!params.id
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: ingresos, isLoading } = useIngresos(periodoData?.id)

  if (!session) return <Redirect href="/login" />
  if (isLoading) return <Cargando />

  const original = editando ? ingresos?.find((i) => i.id === params.id) : undefined
  const titulo = (
    <Stack.Screen options={{ title: editando ? 'Editar ingreso' : 'Cargar ingreso' }} />
  )
  if (editando && !original) {
    return (
      <Formulario>
        {titulo}
        <Texto tenue>No se encontró el ingreso. Puede que ya se haya borrado.</Texto>
      </Formulario>
    )
  }

  return (
    <>
      {titulo}
      <FormularioIngreso
        cabecera={cabecera}
        idIngreso={params.id}
        periodoId={periodoData?.id}
        cerrado={periodoData?.estado === 'cerrado'}
        inicial={{
          descripcion: original?.descripcion ?? '',
          monto: montoParaEditar(original?.monto),
          fecha: original?.fecha ?? hoyLocal(),
          esFijo: original?.es_fijo ?? false,
          cuentaId: original?.cuenta_id ?? '',
        }}
      />
    </>
  )
}

function FormularioIngreso({
  cabecera,
  idIngreso,
  periodoId,
  cerrado,
  inicial,
}: {
  cabecera?: ReactNode
  idIngreso?: string
  periodoId?: string
  cerrado: boolean
  inicial: { descripcion: string; monto: string; fecha: string; esFijo: boolean; cuentaId: string }
}) {
  const editando = !!idIngreso
  const avisar = useAviso()
  const crear = useCrearIngreso()
  const actualizar = useActualizarIngreso()
  const eliminar = useEliminarIngreso()
  const [descripcion, setDescripcion] = useState(inicial.descripcion)
  const [monto, setMonto] = useState(inicial.monto)
  const [fecha, setFecha] = useState(inicial.fecha)
  const [esFijo, setEsFijo] = useState(inicial.esFijo)
  const [cuentaId, setCuentaId] = useState(inicial.cuentaId)
  const { data: cuentas } = useSaldosCuentas()
  // F2: los ingresos van a cuentas en pesos.
  const cuentasPesos = (cuentas ?? []).filter(
    (c) => c.moneda === 'ARS' && (c.activa || c.id === cuentaId),
  )
  const [error, setError] = useState<string | null>(null)

  const ocupado = crear.isPending || actualizar.isPending || eliminar.isPending

  const guardar = async () => {
    setError(null)
    const valor = leerMonto(monto)
    if (!descripcion.trim()) return setError('Falta la descripción.')
    if (!Number.isFinite(valor) || valor <= 0) return setError('El monto debe ser mayor a 0.')
    if (!periodoId) return setError('El mes todavía no está armado.')
    const datos = {
      descripcion: descripcion.trim(),
      monto: valor,
      fecha,
      es_fijo: esFijo,
      cuenta_id: cuentaId || null,
    }
    try {
      if (idIngreso) await actualizar.mutateAsync({ ingresoId: idIngreso, payload: datos })
      else await crear.mutateAsync({ ...datos, periodo_id: periodoId })
      volver()
      avisar(idIngreso ? 'Cambios guardados' : 'Ingreso guardado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!idIngreso) return
    if (!(await confirmar('Borrar ingreso', `¿Borrar "${descripcion}"?`, 'Borrar'))) return
    try {
      await eliminar.mutateAsync(idIngreso)
      volver()
      avisar('Ingreso borrado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario
      pie={
        cerrado ? undefined : (
          <>
            <MensajeError>{error}</MensajeError>
            <Boton
              titulo={ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar ingreso'}
              desactivado={ocupado}
              onPress={guardar}
            />
          </>
        )
      }
    >
      {cabecera}
      {cerrado && <Texto tenue>El mes está cerrado: no se pueden cambiar los ingresos.</Texto>}
      <MontoPrincipal
        etiqueta="Monto"
        value={monto}
        onChangeText={setMonto}
        placeholder="0"
        autoFocus={!editando}
        editable={!cerrado}
      />
      <CampoTexto
        etiqueta="¿De qué es?"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder="Sueldo, aguinaldo…"
        editable={!cerrado}
      />
      {cuentasPesos.length > 0 && (
        <Campo etiqueta="Cuenta donde entra (opcional)">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={cuentasPesos.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
            valor={cuentaId}
            onCambio={(v) => !cerrado && setCuentaId(v === cuentaId ? '' : v)}
          />
        </Campo>
      )}
      <CampoFecha value={fecha} onChange={setFecha} desactivado={cerrado} />
      <Interruptor
        titulo="Ingreso fijo"
        detalle="Se copia solo en los meses siguientes."
        valor={esFijo}
        onCambio={setEsFijo}
        desactivado={cerrado}
      />
      {editando && !cerrado && (
        <Boton
          titulo="Borrar ingreso"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
