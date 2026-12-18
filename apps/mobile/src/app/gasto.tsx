import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router'
import { hoyLocal, periodoActual } from '@finanzasjg/core/formatters'
import { validarGasto, type DatosGasto } from '@finanzasjg/core/presupuesto/api'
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
import { CampoTexto, Formulario, MensajeError, montoParaEditar } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { avisarSiCruzaUmbral } from '../lib/avisos'
import { esErrorDeRed } from '../lib/cola'
import { confirmar } from '../lib/confirmar'
import { MEDIOS_PAGO } from '../lib/medios'
import { leerMonto } from '../lib/monto'
import { usePendientes } from '../lib/pendientes'
import { guardarUltimoGasto, leerUltimoGasto } from '../lib/ultimoGasto'

type Fondos = NonNullable<ReturnType<typeof useFondosMensuales>['data']>

interface Inicial {
  tarjetaId: string
  fondoId: string
  categoriaId: string
  medioPago: MedioPago
  monto: string
  descripcion: string
  fecha: string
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

/** Cargar un gasto nuevo, o editarlo/borrarlo si llega `id`. */
export default function PantallaGasto() {
  const params = useLocalSearchParams<{ periodo?: string; id?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { session } = useAuth()
  const { data: periodoData } = usePeriodo(periodo)
  const { data: fondos, isLoading } = useFondosMensuales(periodoData?.id)
  // undefined: todavia leyendo; null: no hay ultimo gasto guardado.
  const [ultimo, setUltimo] = useState<UltimoGasto | null | undefined>(undefined)

  useEffect(() => {
    leerUltimoGasto().then(setUltimo)
  }, [])

  if (!session) return <Redirect href="/login" />
  if (isLoading || ultimo === undefined) return <Cargando />

  const editando = !!params.id
  const original = buscarGasto(fondos, params.id)
  const titulo = <Stack.Screen options={{ title: editando ? 'Editar gasto' : 'Cargar gasto' }} />

  if (!fondos?.length) {
    return (
      <Formulario>
        {titulo}
        <Texto tenue>Este mes no tiene fondos. Armalo desde la pantalla del mes.</Texto>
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

  let inicial: Inicial
  if (original) {
    inicial = {
      fondoId: original.fondo.id,
      categoriaId: original.categoria.id,
      medioPago: original.mov.medio_pago,
      monto: montoParaEditar(original.mov.monto),
      descripcion: original.mov.descripcion,
      fecha: original.mov.fecha_transaccion,
      tarjetaId: original.mov.tarjeta_id ?? '',
    }
  } else {
    // Gasto nuevo: arranca con el fondo, la categoria y el medio de pago de la ultima vez.
    const previo = resolverUltimoGasto(fondos, ultimo)
    inicial = {
      fondoId: previo.fondo_id,
      categoriaId: previo.categoria_mensual_id,
      medioPago: previo.medio_pago as MedioPago,
      monto: '',
      descripcion: '',
      fecha: hoyLocal(),
      tarjetaId: '',
    }
  }

  return (
    <>
      {titulo}
      <FormularioGasto
        fondos={fondos}
        inicial={inicial}
        idGasto={params.id}
        cerrado={periodoData?.estado === 'cerrado'}
        cuota={
          original?.mov.compra_cuota_id
            ? `${original.mov.numero_cuota}/${original.mov.total_cuotas}`
            : null
        }
      />
    </>
  )
}

function FormularioGasto({
  fondos,
  inicial,
  idGasto,
  cerrado,
  cuota,
}: {
  fondos: Fondos
  inicial: Inicial
  idGasto?: string
  cerrado: boolean
  cuota: string | null
}) {
  const editando = !!idGasto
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
  const [error, setError] = useState<string | null>(null)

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
      })
    }
  }

  const guardar = async () => {
    setError(null)
    const datos: DatosGasto = {
      categoria_mensual_id: categoriaId,
      descripcion,
      monto: leerMonto(monto),
      fecha_transaccion: fecha,
      medio_pago: medioPago,
      tarjeta_id: medioPago === 'credito' ? tarjetaId || null : null,
    }
    try {
      // Se valida antes para no guardar sin conexion un gasto que despues se rechace.
      const montoValido = validarGasto(datos)
      if (editando && idGasto) {
        await actualizarGasto.mutateAsync({ movimientoId: idGasto, payload: datos })
        router.back()
        return
      }
      try {
        await crearGasto.mutateAsync(datos)
      } catch (e) {
        if (!esErrorDeRed(e)) throw e
        // N4: sin conexion queda guardado y se sube solo al volver la red.
        const categoria = categorias.find((cat) => cat.id === categoriaId)
        await agregar(datos, `${fondo?.nombre ?? ''} › ${categoria?.nombre ?? ''}`)
        await recordarSeleccion()
        router.back()
        return
      }
      await recordarSeleccion()
      router.back()
      // N1: el aviso usa el fondo como estaba antes de este gasto.
      avisarSiCruzaUmbral(fondo, montoValido).catch(() => undefined)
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
      router.back()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const soloLectura = cerrado || esCuota

  return (
    <Formulario>
      {cerrado && <Texto tenue>El mes está cerrado: no se pueden cargar ni cambiar gastos.</Texto>}
      {esCuota && (
        <Texto tenue>
          Es la cuota {cuota} de una compra con tarjeta: se cambia desde Tarjetas.
        </Texto>
      )}
      <CampoTexto
        etiqueta="Monto"
        grande
        value={monto}
        onChangeText={setMonto}
        keyboardType="decimal-pad"
        placeholder="0,00"
        autoFocus={!editando}
        editable={!soloLectura}
      />
      <CampoTexto
        etiqueta="Descripción"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder="Supermercado, nafta…"
        editable={!soloLectura}
      />
      <Campo etiqueta="Fondo">
        <Chips
          etiquetaAccesible="Fondo"
          opciones={fondos.map((f) => ({ valor: f.id, etiqueta: f.nombre }))}
          valor={fondoId}
          onCambio={(id) => {
            if (soloLectura) return
            setFondoId(id)
            setCategoriaId('')
          }}
        />
      </Campo>
      {fondo && (
        <Campo etiqueta="Categoría">
          {categorias.length ? (
            <Chips
              etiquetaAccesible="Categoría"
              opciones={categorias.map((cat) => ({ valor: cat.id, etiqueta: cat.nombre }))}
              valor={categoriaId}
              onCambio={(id) => !soloLectura && setCategoriaId(id)}
            />
          ) : (
            <Texto tenue>Este fondo no tiene categorías.</Texto>
          )}
        </Campo>
      )}
      <Campo etiqueta="Medio de pago">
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
      <CampoTexto
        etiqueta="Fecha (AAAA-MM-DD)"
        value={fecha}
        onChangeText={setFecha}
        keyboardType="numbers-and-punctuation"
        editable={!soloLectura}
      />
      <MensajeError>{error}</MensajeError>
      {!soloLectura && (
        <View style={{ gap: 12 }}>
          <Boton
            titulo={ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar gasto'}
            desactivado={ocupado}
            onPress={guardar}
          />
          {editando && (
            <Boton titulo="Borrar gasto" secundario desactivado={ocupado} onPress={borrar} />
          )}
        </View>
      )}
    </Formulario>
  )
}
