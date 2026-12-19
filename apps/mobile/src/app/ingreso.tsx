import { useState } from 'react'
import { Switch, View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import {
  useActualizarIngreso,
  useCrearIngreso,
  useEliminarIngreso,
  useIngresos,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { CampoTexto, Formulario, MensajeError, montoParaEditar } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { Chips } from '../componentes/Chips'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { leerMonto } from '../lib/monto'

/** Cargar un ingreso del mes, o editarlo/borrarlo si llega `id`. */
export default function PantallaIngreso() {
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
  idIngreso,
  periodoId,
  cerrado,
  inicial,
}: {
  idIngreso?: string
  periodoId?: string
  cerrado: boolean
  inicial: { descripcion: string; monto: string; fecha: string; esFijo: boolean; cuentaId: string }
}) {
  const editando = !!idIngreso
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
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!idIngreso) return
    if (!(await confirmar('Borrar ingreso', `¿Borrar "${descripcion}"?`, 'Borrar'))) return
    try {
      await eliminar.mutateAsync(idIngreso)
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario>
      {cerrado && <Texto tenue>El mes está cerrado: no se pueden cambiar los ingresos.</Texto>}
      <CampoTexto
        etiqueta="Monto"
        grande
        value={monto}
        onChangeText={setMonto}
        keyboardType="decimal-pad"
        placeholder="0,00"
        autoFocus={!editando}
        editable={!cerrado}
      />
      <CampoTexto
        etiqueta="Descripción"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder="Sueldo, aguinaldo…"
        editable={!cerrado}
      />
      <CampoTexto
        etiqueta="Fecha (AAAA-MM-DD)"
        value={fecha}
        onChangeText={setFecha}
        keyboardType="numbers-and-punctuation"
        editable={!cerrado}
      />
      {cuentasPesos.length > 0 && (
        <Campo etiqueta="Cuenta donde entra">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={cuentasPesos.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
            valor={cuentaId}
            onCambio={(v) => !cerrado && setCuentaId(v === cuentaId ? '' : v)}
          />
        </Campo>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Texto>Ingreso fijo</Texto>
          <Texto variante="chico" tenue>
            Se copia solo en los meses siguientes.
          </Texto>
        </View>
        <Switch
          accessibilityLabel="Ingreso fijo"
          value={esFijo}
          onValueChange={setEsFijo}
          disabled={cerrado}
        />
      </View>
      <MensajeError>{error}</MensajeError>
      {!cerrado && (
        <View style={{ gap: 12 }}>
          <Boton
            titulo={ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar ingreso'}
            desactivado={ocupado}
            onPress={guardar}
          />
          {editando && (
            <Boton
              titulo="Borrar ingreso"
              variante="peligro"
              desactivado={ocupado}
              onPress={borrar}
            />
          )}
        </View>
      )}
    </Formulario>
  )
}
