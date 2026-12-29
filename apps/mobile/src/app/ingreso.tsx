import { useState, type ReactNode } from 'react'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { formatCurrency, hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import { filaIngreso } from '@finanzasjg/core/ingresos/api'
import { useEditarIngresoFijo, useHayMesesDespues } from '@finanzasjg/core/ingresos/hooks'
import {
  aPesos,
  NOMBRE_COTIZACION,
  type Moneda,
  type TipoCotizacionGasto,
} from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import {
  useActualizarIngreso,
  useCrearIngreso,
  useEliminarIngreso,
  useIngresos,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { useAviso } from '../componentes/Aviso'
import { CampoFecha } from '../componentes/CampoFecha'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../componentes/Formulario'
import { Boton, Campo, Cargando, Interruptor, Texto } from '../componentes/ui'
import { Chips } from '../componentes/Chips'
import { Segmentado } from '../componentes/Segmentado'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { useAuth } from '../lib/auth'
import { confirmar } from '../lib/confirmar'
import { leerMonto, montoParaEditar } from '../lib/monto'
import { volver } from '../lib/volver'

/** Cargar un ingreso del mes, o editarlo/borrarlo si llega `id`. */
export default function PantallaIngreso({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{ periodo?: string; id?: string; fijo?: string }>()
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
        periodo={periodo}
        periodoId={periodoData?.id}
        cerrado={periodoData?.estado === 'cerrado'}
        inicial={{
          descripcion: original?.descripcion ?? '',
          monto: montoParaEditar(original?.monto_original ?? original?.monto),
          moneda: original?.moneda === 'USD' ? 'USD' : 'ARS',
          cotizacion: montoParaEditar(original?.cotizacion),
          tipoCotizacion: (original?.tipo_cotizacion as TipoCotizacionGasto | null) ?? 'mep',
          fecha: original?.fecha ?? hoyLocal(),
          esFijo: original?.es_fijo ?? params.fijo === '1',
          cuentaId: original?.cuenta_id ?? '',
        }}
      />
    </>
  )
}

function FormularioIngreso({
  cabecera,
  idIngreso,
  periodo,
  periodoId,
  cerrado,
  inicial,
}: {
  cabecera?: ReactNode
  idIngreso?: string
  periodo: string
  periodoId?: string
  cerrado: boolean
  inicial: {
    descripcion: string
    monto: string
    moneda: Moneda
    cotizacion: string
    tipoCotizacion: TipoCotizacionGasto
    fecha: string
    esFijo: boolean
    cuentaId: string
  }
}) {
  const editando = !!idIngreso
  const avisar = useAviso()
  const crear = useCrearIngreso()
  const actualizar = useActualizarIngreso()
  const editarFijo = useEditarIngresoFijo()
  const eliminar = useEliminarIngreso()
  const [descripcion, setDescripcion] = useState(inicial.descripcion)
  const [monto, setMonto] = useState(inicial.monto)
  const [moneda, setMoneda] = useState<Moneda>(inicial.moneda)
  const [cotizacion, setCotizacion] = useState(inicial.cotizacion)
  const [tipoCotizacion, setTipoCotizacion] = useState<TipoCotizacionGasto>(inicial.tipoCotizacion)
  const { data: cotizaciones } = useCotizaciones()
  const [siguientes, setSiguientes] = useState(true)
  const hayMesesDespues = useHayMesesDespues(periodo)
  const [fecha, setFecha] = useState(inicial.fecha)
  const [esFijo, setEsFijo] = useState(inicial.esFijo)
  const [cuentaId, setCuentaId] = useState(inicial.cuentaId)
  const { data: cuentas } = useSaldosCuentas()
  // Una cuenta en dólares solo recibe ingresos en dólares.
  const cuentasPosibles = (cuentas ?? []).filter(
    (c) => (moneda === 'USD' || c.moneda === 'ARS') && (c.activa || c.id === cuentaId),
  )
  const [error, setError] = useState<string | null>(null)

  const ocupado =
    crear.isPending || actualizar.isPending || editarFijo.isPending || eliminar.isPending
  const preguntarSiguientes = editando && inicial.esFijo && esFijo && hayMesesDespues && !cerrado
  const enPesos =
    moneda === 'USD' && leerMonto(monto) > 0 && leerMonto(cotizacion) > 0
      ? aPesos(leerMonto(monto), leerMonto(cotizacion))
      : null

  const elegirCotizacion = (tipo: TipoCotizacionGasto) => {
    setTipoCotizacion(tipo)
    const valor = tipo === 'manual' ? undefined : cotizaciones?.[tipo]?.valor
    if (valor) setCotizacion(montoParaEditar(valor))
  }

  const elegirMoneda = (m: Moneda) => {
    setMoneda(m)
    if (m === 'USD' && !cotizacion) elegirCotizacion(tipoCotizacion)
    if (m === 'ARS' && cuentas?.find((c) => c.id === cuentaId)?.moneda === 'USD') setCuentaId('')
  }

  const guardar = async () => {
    setError(null)
    if (!periodoId) return setError('El mes todavía no está armado.')
    try {
      const fila = filaIngreso({
        descripcion,
        monto: leerMonto(monto),
        moneda,
        cotizacion: leerMonto(cotizacion),
        tipo_cotizacion: tipoCotizacion,
        fecha,
        es_fijo: esFijo,
        cuenta_id: cuentaId,
      })
      let otros = 0
      if (!idIngreso) await crear.mutateAsync({ ...fila, periodo_id: periodoId })
      else if (preguntarSiguientes && siguientes)
        otros = await editarFijo.mutateAsync({ id: idIngreso, fila })
      else await actualizar.mutateAsync({ ingresoId: idIngreso, payload: fila })
      volver()
      avisar(
        otros > 0
          ? `Cambiado también en ${otros === 1 ? 'el mes siguiente' : `${otros} meses siguientes`}`
          : idIngreso
            ? 'Cambios guardados'
            : 'Ingreso guardado',
      )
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
      <Segmentado
        etiquetaAccesible="Tipo de ingreso"
        opciones={[
          { valor: 'fijo', etiqueta: 'Fijo (salario)' },
          { valor: 'extra', etiqueta: 'Variable (extra)' },
        ]}
        valor={esFijo ? 'fijo' : 'extra'}
        onCambio={(v) => setEsFijo(v === 'fijo')}
        desactivado={cerrado}
      />
      <Texto variante="chico" tenue>
        {esFijo
          ? 'Se copia solo al armar cada mes y forma parte de la evolución de tu salario.'
          : 'Solo entra en este mes. El aguinaldo y los bonos van acá.'}
      </Texto>
      <MontoPrincipal
        etiqueta={moneda === 'USD' ? 'Monto en dólares' : 'Monto'}
        accion={
          <Segmentado
            compacto
            etiquetaAccesible="Moneda"
            opciones={[
              { valor: 'ARS', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
            valor={moneda}
            onCambio={elegirMoneda}
            desactivado={cerrado}
          />
        }
        value={monto}
        onChangeText={setMonto}
        placeholder="0"
        autoFocus={!editando}
        editable={!cerrado}
      />
      {moneda === 'USD' && (
        <>
          <Campo etiqueta="Dólar">
            <Chips
              etiquetaAccesible="Tipo de dólar"
              opciones={Object.entries(NOMBRE_COTIZACION).map(([valor, etiqueta]) => ({
                valor,
                etiqueta,
              }))}
              valor={tipoCotizacion}
              onCambio={(v) => !cerrado && elegirCotizacion(v as TipoCotizacionGasto)}
            />
          </Campo>
          <CampoMonto
            etiqueta="Cotización"
            value={cotizacion}
            onChangeText={(v) => {
              setCotizacion(v)
              setTipoCotizacion('manual')
            }}
            editable={!cerrado}
          />
          <Texto tenue>
            {enPesos != null
              ? `Suma ${formatCurrency(enPesos)} a la plata del mes.`
              : 'Cargá el monto y la cotización para ver cuánto es en pesos.'}
          </Texto>
        </>
      )}
      <CampoTexto
        etiqueta="¿De qué es?"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder="Sueldo, aguinaldo…"
        editable={!cerrado}
      />
      {cuentasPosibles.length > 0 && (
        <Campo etiqueta="Cuenta donde entra (opcional)">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={cuentasPosibles.map((c) => ({
              valor: c.id,
              etiqueta: c.moneda === 'USD' ? `${c.nombre} (USD)` : c.nombre,
            }))}
            valor={cuentaId}
            onCambio={(v) => !cerrado && setCuentaId(v === cuentaId ? '' : v)}
          />
        </Campo>
      )}
      <CampoFecha value={fecha} onChange={setFecha} desactivado={cerrado} />
      {preguntarSiguientes && (
        <Interruptor
          titulo="Cambiar también los meses siguientes"
          detalle="Los que ya armaste con este mismo monto."
          valor={siguientes}
          onCambio={setSiguientes}
        />
      )}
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
