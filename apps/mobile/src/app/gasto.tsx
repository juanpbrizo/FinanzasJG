import { useEffect, useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { formatCurrency, hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import {
  aPesos,
  NOMBRE_COTIZACION,
  type Moneda,
  type TipoCotizacionGasto,
} from '@finanzasjg/core/moneda/cotizaciones'
import { useCotizaciones } from '@finanzasjg/core/moneda/hooks'
import { deudaDelFondo } from '@finanzasjg/core/deudas/calcular'
import { useDeudas } from '@finanzasjg/core/deudas/hooks'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import {
  buscarRegla,
  categoriaDelMes,
  patronSugerido,
  type Regla,
} from '@finanzasjg/core/reglas/aplicar'
import { useGuardarRegla, useReglas } from '@finanzasjg/core/reglas/hooks'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDelMes } from '@finanzasjg/core/tags/tags'
import { validarGasto, type DatosGasto } from '@finanzasjg/core/presupuesto/api'
import { fondosVigentes } from '@finanzasjg/core/presupuesto/estadoFondo'
import {
  useActualizarGasto,
  useCrearGasto,
  useEliminarGasto,
  useFondosMensuales,
  usePeriodo,
} from '@finanzasjg/core/presupuesto/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import type { MedioPago } from '@finanzasjg/core/tipos'
import { resolverUltimoGasto, type UltimoGasto } from '@finanzasjg/core/ultimoGasto'
import { Chips } from '../componentes/Chips'
import { useAviso } from '../componentes/Aviso'
import { CampoFecha } from '../componentes/CampoFecha'
import {
  CampoMonto,
  CampoTexto,
  Formulario,
  MensajeError,
  MontoPrincipal,
} from '../componentes/Formulario'
import { SelectorTag } from '../componentes/SelectorTag'
import { Segmentado } from '../componentes/Segmentado'
import { Boton, Campo, Cargando, IconoTile, Interruptor, Texto, Vacio } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { avisarSiCruzaUmbral } from '../lib/avisos'
import { esErrorDeRed } from '../lib/cola'
import { confirmar } from '../lib/confirmar'
import { useIdentidadFondo } from '../lib/identidad'
import { MEDIOS_PAGO } from '../lib/medios'
import { leerMonto, montoParaEditar } from '../lib/monto'
import { usePendientes } from '../lib/pendientes'
import { guardarUltimoGasto, leerUltimoGasto } from '../lib/ultimoGasto'
import { volver } from '../lib/volver'

type Fondos = NonNullable<ReturnType<typeof useFondosMensuales>['data']>

interface Inicial {
  tarjetaId: string
  fondoId: string
  categoriaId: string
  medioPago: MedioPago
  monto: string
  descripcion: string
  fecha: string
  moneda: Moneda
  cotizacion: string
  tipoCotizacion: TipoCotizacionGasto
  cuentaId: string
}

/** Busca el gasto a editar en los fondos del mes, que ya traen sus movimientos. */
function buscarGasto(fondos: Fondos | undefined, id: string | undefined) {
  if (!id) return null
  for (const f of fondos ?? []) {
    for (const cat of f.categorias_mensuales ?? []) {
      const mov = (cat.movimientos ?? []).find((m) => m.id === id)
      if (mov) return { fondo: f, categoria: cat, mov }
    }
  }
  return null
}

/**
 * Cargar un gasto nuevo, o editarlo/borrarlo si llega `id`. Con `fondo` (se entra
 * desde el detalle de un fondo) el gasto nuevo va a ese fondo y no se ofrecen otros.
 */
export default function PantallaGasto({ cabecera }: { cabecera?: ReactNode }) {
  const params = useLocalSearchParams<{ periodo?: string; id?: string; fondo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const sinFondos = useSinFondos()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: todos, isLoading } = useFondosMensuales(periodoData?.id)
  // undefined: todavia leyendo; null: no hay ultimo gasto guardado.
  const [ultimo, setUltimo] = useState<UltimoGasto | null | undefined>(undefined)

  useEffect(() => {
    leerUltimoGasto().then(setUltimo)
  }, [])

  if (!session) return <Redirect href="/login" />
  if (isLoading || ultimo === undefined) return <Cargando />

  const editando = !!params.id
  const original = buscarGasto(todos, params.id)
  const fondos = fondosVigentes(todos, original?.fondo.id)
  const titulo = <Stack.Screen options={{ title: editando ? 'Editar gasto' : 'Cargar gasto' }} />

  // Sin fondos alcanza con el mes armado: el primer tag se crea al cargar.
  if (sinFondos ? !periodoData : !fondos.length) {
    return (
      <Formulario>
        {titulo}
        {cabecera}
        <Vacio
          icono="calendar-outline"
          titulo={
            sinFondos ? 'Este mes todavía no está armado' : 'Este mes todavía no tiene fondos'
          }
          detalle={
            sinFondos
              ? 'Armalo para poder cargar tus gastos.'
              : 'Armá el mes para poder repartir y cargar tus gastos.'
          }
          accion="Ir al mes"
          onAccion={() => router.dismissTo('/')}
        />
      </Formulario>
    )
  }
  if (editando && !original) {
    return (
      <Formulario>
        {titulo}
        <Texto tenue>No se encontró el gasto. Puede que ya se haya borrado.</Texto>
      </Formulario>
    )
  }

  const fondoFijo = editando ? undefined : fondos.find((f) => f.id === params.fondo)

  let inicial: Inicial
  if (original) {
    inicial = {
      fondoId: original.fondo.id,
      categoriaId: original.categoria.id,
      medioPago: original.mov.medio_pago,
      monto: montoParaEditar(
        original.mov.moneda === 'USD' ? original.mov.monto_original : original.mov.monto,
      ),
      descripcion: original.mov.descripcion,
      fecha: original.mov.fecha_transaccion,
      tarjetaId: original.mov.tarjeta_id ?? '',
      moneda: original.mov.moneda === 'USD' ? 'USD' : 'ARS',
      cotizacion: montoParaEditar(original.mov.cotizacion),
      tipoCotizacion: (original.mov.tipo_cotizacion as TipoCotizacionGasto | null) ?? 'oficial',
      cuentaId: original.mov.cuenta_id ?? '',
    }
  } else {
    // Gasto nuevo: arranca con el fondo, la categoria y el medio de pago de la ultima vez.
    const previo = resolverUltimoGasto(fondos, ultimo)
    const categoriasFijas = fondoFijo?.categorias_mensuales ?? []
    const categoriaFija =
      previo.fondo_id === fondoFijo?.id
        ? previo.categoria_mensual_id
        : categoriasFijas.length === 1
          ? categoriasFijas[0].id
          : ''
    inicial = {
      fondoId: fondoFijo?.id ?? previo.fondo_id,
      categoriaId: fondoFijo ? categoriaFija : previo.categoria_mensual_id,
      medioPago: previo.medio_pago as MedioPago,
      monto: '',
      descripcion: '',
      fecha: hoyLocal(),
      tarjetaId: '',
      moneda: 'ARS',
      cotizacion: '',
      tipoCotizacion: 'oficial',
      cuentaId: previo.cuenta_id,
    }
  }

  return (
    <>
      {titulo}
      <FormularioGasto
        cabecera={cabecera}
        fondos={fondos}
        periodoId={periodoData?.id}
        fondoFijo={!!fondoFijo}
        inicial={inicial}
        idGasto={params.id}
        cerrado={periodoData?.estado === 'cerrado'}
        cuota={
          original?.mov.compra_cuota_id
            ? `${original.mov.numero_cuota}/${original.mov.total_cuotas}`
            : null
        }
        compraId={original?.mov.compra_cuota_id ?? null}
      />
    </>
  )
}

function FormularioGasto({
  cabecera,
  fondos,
  periodoId,
  fondoFijo,
  inicial,
  idGasto,
  cerrado,
  cuota,
  compraId,
}: {
  cabecera?: ReactNode
  fondos: Fondos
  periodoId?: string
  /** Se entro desde un fondo: el gasto va ahi y no se elige otro. */
  fondoFijo: boolean
  inicial: Inicial
  idGasto?: string
  cerrado: boolean
  cuota: string | null
  compraId: string | null
}) {
  const editando = !!idGasto
  const sinFondos = useSinFondos()
  const avisar = useAviso()
  const identidad = useIdentidadFondo()
  const crearGasto = useCrearGasto()
  const actualizarGasto = useActualizarGasto()
  const eliminarGasto = useEliminarGasto()
  const { agregar } = usePendientes()

  const [fondoId, setFondoId] = useState(inicial.fondoId)
  const [categoriaId, setCategoriaId] = useState(inicial.categoriaId)
  const [medioPago, setMedioPago] = useState<MedioPago>(inicial.medioPago)
  const [monto, setMonto] = useState(inicial.monto)
  const [descripcion, setDescripcion] = useState(inicial.descripcion)
  const [fecha, setFecha] = useState(inicial.fecha)
  const [tarjetaId, setTarjetaId] = useState(inicial.tarjetaId)
  const { data: tarjetas } = useTarjetas()
  const { data: deudas } = useDeudas()
  const deuda = editando
    ? undefined
    : deudaDelFondo(
        fondos.find((f) => f.id === fondoId),
        deudas,
      )
  const [error, setError] = useState<string | null>(null)
  // F1: gasto en dolares.
  const [moneda, setMoneda] = useState<Moneda>(inicial.moneda)
  const [cotizacion, setCotizacion] = useState(inicial.cotizacion)
  const [tipoCotizacion, setTipoCotizacion] = useState<TipoCotizacionGasto>(inicial.tipoCotizacion)
  const { data: cotizaciones } = useCotizaciones()
  // F5: reglas de categoria por descripcion.
  const { data: reglas } = useReglas()
  const guardarRegla = useGuardarRegla()
  const [categoriaManual, setCategoriaManual] = useState(editando)
  const [reglaAplicada, setReglaAplicada] = useState<Regla | null>(null)
  const [recordar, setRecordar] = useState(false)

  // El error es del intento anterior: al corregir un campo deja de valer.
  const alCambiar =
    <T,>(fijar: (valor: T) => void) =>
    (valor: T) => {
      setError(null)
      fijar(valor)
    }

  const cambiarDescripcion = (texto: string) => {
    setDescripcion(texto)
    if (categoriaManual) return
    const regla = buscarRegla(texto, reglas ?? [])
    const posibles = fondoFijo ? fondos.filter((f) => f.id === fondoId) : fondos
    const destino = regla ? categoriaDelMes(posibles, regla.categoria_plantilla_id) : null
    setReglaAplicada(destino ? regla : null)
    if (destino) {
      setFondoId(destino.fondo_id)
      setCategoriaId(destino.categoria_mensual_id)
    }
  }
  // F2: cuenta de donde sale la plata (una cuenta en dolares solo acepta dolares).
  const [cuentaId, setCuentaId] = useState(inicial.cuentaId)
  const { data: cuentas } = useSaldosCuentas()
  const cuentasPosibles = (cuentas ?? []).filter(
    (c) => (c.activa || c.id === cuentaId) && (moneda === 'USD' || c.moneda === 'ARS'),
  )
  const enPesos =
    moneda === 'USD' && leerMonto(monto) > 0 && leerMonto(cotizacion) > 0
      ? aPesos(leerMonto(monto), leerMonto(cotizacion))
      : null

  const elegirCotizacion = (tipo: TipoCotizacionGasto) => {
    setError(null)
    setTipoCotizacion(tipo)
    const valor = tipo === 'manual' ? undefined : cotizaciones?.[tipo]?.valor
    if (valor) setCotizacion(montoParaEditar(valor))
  }

  const elegirMoneda = (m: Moneda) => {
    setError(null)
    setMoneda(m)
    if (m === 'USD' && !cotizacion)
      elegirCotizacion(medioPago === 'credito' ? 'tarjeta' : 'oficial')
  }

  const fondo = fondos.find((f) => f.id === fondoId)
  const categorias = fondo?.categorias_mensuales ?? []
  const esCuota = cuota !== null
  const ocupado = crearGasto.isPending || actualizarGasto.isPending || eliminarGasto.isPending

  const recordarSeleccion = async () => {
    const categoria = categorias.find((cat) => cat.id === categoriaId)
    if (fondo && categoria) {
      await guardarUltimoGasto({
        fondoNombre: fondo.nombre,
        categoriaNombre: categoria.nombre,
        medioPago,
        cuentaId: cuentaId || null,
      })
      if (recordar && categoria.plantilla_id) {
        guardarRegla
          .mutateAsync({
            patron: patronSugerido(descripcion),
            categoriaPlantillaId: categoria.plantilla_id,
          })
          .catch(() => undefined)
      }
    }
  }

  const categoriaElegida = categorias.find((cat) => cat.id === categoriaId)
  const puedeRecordar =
    !editando &&
    !reglaAplicada &&
    Boolean(categoriaElegida?.plantilla_id) &&
    patronSugerido(descripcion).length >= 2

  const guardar = async () => {
    setError(null)
    const datos: DatosGasto = {
      categoria_mensual_id: categoriaId,
      descripcion,
      monto: moneda === 'USD' ? (enPesos ?? 0) : leerMonto(monto),
      fecha_transaccion: fecha,
      medio_pago: medioPago,
      tarjeta_id: medioPago === 'credito' ? tarjetaId || null : null,
      moneda,
      monto_original: moneda === 'USD' ? leerMonto(monto) : null,
      cotizacion: moneda === 'USD' ? leerMonto(cotizacion) : null,
      tipo_cotizacion: moneda === 'USD' ? tipoCotizacion : null,
      cuenta_id:
        medioPago !== 'credito' && cuentasPosibles.some((c) => c.id === cuentaId) ? cuentaId : null,
    }
    try {
      // Se valida antes para no guardar sin conexion un gasto que despues se rechace.
      const montoValido = validarGasto(datos)
      if (editando && idGasto) {
        await actualizarGasto.mutateAsync({ movimientoId: idGasto, payload: datos })
        volver()
        avisar('Cambios guardados')
        return
      }
      try {
        await crearGasto.mutateAsync(datos)
      } catch (e) {
        if (!esErrorDeRed(e)) throw e
        // N4: sin conexion queda guardado y se sube solo al volver la red.
        const categoria = categorias.find((cat) => cat.id === categoriaId)
        await agregar(
          datos,
          sinFondos
            ? (categoria?.nombre ?? '')
            : `${fondo?.nombre ?? ''} › ${categoria?.nombre ?? ''}`,
        )
        await recordarSeleccion()
        volver()
        avisar('Guardado sin conexión: se sube solo')
        return
      }
      await recordarSeleccion()
      volver()
      const destino = sinFondos ? categoriaElegida?.nombre : fondo?.nombre
      avisar(`Gasto guardado en ${destino ?? 'el mes'}`)
      // N1: el aviso usa el fondo como estaba antes de este gasto.
      if (!sinFondos) avisarSiCruzaUmbral(fondo, montoValido).catch(() => undefined)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const borrar = async () => {
    if (!idGasto) return
    const ok = await confirmar(
      'Borrar gasto',
      `¿Borrar "${descripcion}"? No se puede deshacer.`,
      'Borrar',
    )
    if (!ok) return
    try {
      await eliminarGasto.mutateAsync(idGasto)
      volver()
      avisar('Gasto borrado')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const soloLectura = cerrado || esCuota

  return (
    <Formulario
      pie={
        soloLectura ? undefined : (
          <>
            <MensajeError>{error}</MensajeError>
            <Boton
              titulo={ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar gasto'}
              desactivado={ocupado}
              onPress={guardar}
            />
          </>
        )
      }
    >
      {cabecera}
      {cerrado && <Texto tenue>El mes está cerrado: no se pueden cargar ni cambiar gastos.</Texto>}
      {esCuota && (
        <>
          <Texto tenue>
            Es la cuota {cuota} de una compra con tarjeta: se corrige o se borra desde la compra.
          </Texto>
          {compraId && (
            <Boton
              titulo="Ver la compra"
              onPress={() => router.replace({ pathname: '/compra/[id]', params: { id: compraId } })}
            />
          )}
        </>
      )}
      <MontoPrincipal
        etiqueta={moneda === 'USD' ? 'Monto en dólares' : 'Monto'}
        value={monto}
        onChangeText={alCambiar(setMonto)}
        placeholder="0"
        autoFocus={!editando}
        editable={!soloLectura}
        accion={
          esCuota ? undefined : (
            <Segmentado
              compacto
              etiquetaAccesible="Moneda"
              opciones={[
                { valor: 'ARS', etiqueta: 'Pesos' },
                { valor: 'USD', etiqueta: 'Dólares' },
              ]}
              valor={moneda}
              onCambio={elegirMoneda}
              desactivado={soloLectura}
            />
          )
        }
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
              onCambio={(v) => !soloLectura && elegirCotizacion(v as TipoCotizacionGasto)}
            />
          </Campo>
          <CampoMonto
            etiqueta="Cotización"
            value={cotizacion}
            onChangeText={alCambiar((v: string) => {
              setCotizacion(v)
              setTipoCotizacion('manual')
            })}
            editable={!soloLectura}
          />
          <Texto tenue>
            {enPesos != null
              ? `Se registran ${formatCurrency(enPesos)} en el presupuesto.`
              : 'Cargá el monto y la cotización para ver cuánto es en pesos.'}
          </Texto>
        </>
      )}
      <CampoTexto
        etiqueta="¿En qué gastaste?"
        value={descripcion}
        onChangeText={alCambiar(cambiarDescripcion)}
        placeholder="Supermercado, nafta…"
        editable={!soloLectura}
      />
      {sinFondos ? (
        <SelectorTag
          tags={tagsDelMes(fondos, inicial.categoriaId)}
          valor={categoriaId}
          periodoId={periodoId}
          desactivado={soloLectura}
          onCambio={(categoria, fondoDelTag) => {
            setError(null)
            setCategoriaManual(true)
            setReglaAplicada(null)
            setFondoId(fondoDelTag)
            setCategoriaId(categoria)
          }}
        />
      ) : (
        <>
          <Campo etiqueta="Fondo">
            {fondoFijo && fondo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <IconoTile identidad={identidad(fondo.nombre)} tamano={36} />
                <Texto style={{ fontWeight: '700' }}>{fondo.nombre}</Texto>
              </View>
            ) : (
              <Chips
                etiquetaAccesible="Fondo"
                opciones={fondos.map((f) => ({
                  valor: f.id,
                  etiqueta: f.nombre,
                  identidad: identidad(f.nombre),
                }))}
                valor={fondoId}
                onCambio={(id) => {
                  if (soloLectura) return
                  const suyas = fondos.find((f) => f.id === id)?.categorias_mensuales ?? []
                  setError(null)
                  setCategoriaManual(true)
                  setReglaAplicada(null)
                  setFondoId(id)
                  // Con una sola categoría no hay nada que elegir.
                  setCategoriaId(suyas.length === 1 ? suyas[0].id : '')
                }}
              />
            )}
            {!!deuda && deuda.saldo > 0 && (
              <Texto variante="chico" tenue>
                Este gasto no baja lo que debés. Para eso usá «Pago de deuda» en el botón +.
              </Texto>
            )}
          </Campo>
          {fondo && (
            <Campo etiqueta="Categoría">
              {categorias.length ? (
                <Chips
                  etiquetaAccesible="Categoría"
                  opciones={categorias.map((cat) => ({ valor: cat.id, etiqueta: cat.nombre }))}
                  valor={categoriaId}
                  onCambio={(id) => {
                    if (soloLectura) return
                    setError(null)
                    setCategoriaManual(true)
                    setReglaAplicada(null)
                    setCategoriaId(id)
                  }}
                />
              ) : (
                <Texto tenue>Este fondo no tiene categorías.</Texto>
              )}
            </Campo>
          )}
        </>
      )}
      {reglaAplicada && (
        <Texto variante="chico" tenue>
          {sinFondos ? 'Tag elegido' : 'Categoría elegida'} por la regla «{reglaAplicada.patron}».
        </Texto>
      )}
      {puedeRecordar && (
        <Interruptor
          titulo={sinFondos ? 'Usar siempre este tag' : 'Usar siempre esta categoría'}
          detalle={`Para los gastos con «${patronSugerido(descripcion)}»`}
          valor={recordar}
          onCambio={setRecordar}
        />
      )}
      <Campo etiqueta="¿Cómo pagaste?">
        <Chips
          etiquetaAccesible="Medio de pago"
          opciones={MEDIOS_PAGO}
          valor={medioPago}
          onCambio={(v) => !soloLectura && setMedioPago(v as MedioPago)}
        />
      </Campo>
      {medioPago === 'credito' && !esCuota && (
        <Campo etiqueta="Tarjeta (para el resumen)">
          <Chips
            etiquetaAccesible="Tarjeta"
            opciones={(tarjetas ?? [])
              .filter((t) => t.activa)
              .map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
            valor={tarjetaId}
            onCambio={(v) => !soloLectura && setTarjetaId(v === tarjetaId ? '' : v)}
          />
        </Campo>
      )}
      {medioPago !== 'credito' && !esCuota && cuentasPosibles.length > 0 && (
        <Campo etiqueta="Cuenta (opcional)">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={cuentasPosibles.map((c) => ({
              valor: c.id,
              etiqueta: c.moneda === 'USD' ? `${c.nombre} (USD)` : c.nombre,
            }))}
            valor={cuentaId}
            onCambio={(v) => !soloLectura && setCuentaId(v === cuentaId ? '' : v)}
          />
        </Campo>
      )}
      <CampoFecha value={fecha} onChange={alCambiar(setFecha)} desactivado={soloLectura} />
      {editando && !soloLectura && (
        <Boton
          titulo="Borrar gasto"
          icono="trash-outline"
          variante="peligro"
          desactivado={ocupado}
          onPress={borrar}
        />
      )}
    </Formulario>
  )
}
