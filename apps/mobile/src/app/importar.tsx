import { useMemo, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  periodoActual,
} from '@finanzasjg/core/formatters'
import { useSinFondos } from '@finanzasjg/core/preferencias/hooks'
import { tagsDelMes } from '@finanzasjg/core/tags/tags'
import { fondosVigentes } from '@finanzasjg/core/presupuesto/estadoFondo'
import { useFondosMensuales, useIngresos, usePeriodo } from '@finanzasjg/core/presupuesto/hooks'
import { useReglas } from '@finanzasjg/core/reglas/hooks'
import { buscarRegla, categoriaDelMes } from '@finanzasjg/core/reglas/aplicar'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import { useTarjetas } from '@finanzasjg/core/tarjetas/hooks'
import { useImportarMovimientos } from '@finanzasjg/core/importar/hooks'
import {
  armarFilas,
  claveMovimiento,
  detectarColumnas,
  leerCsv,
  type Columnas,
  type Tabla,
} from '@finanzasjg/core/importar/tabla'
import { Chips } from '../componentes/Chips'
import { Formulario, MensajeError } from '../componentes/Formulario'
import { Boton, Campo, Cargando, Tarjeta, Texto } from '../componentes/ui'
import { decodificarTexto } from '../lib/texto'
import { useColores } from '../lib/tema'

type Origen = 'banco' | 'tarjeta'
type Cambio = { incluir?: boolean; categoria?: string }

async function leerArchivo(nombre: string, uri: string): Promise<Tabla> {
  // En la web el selector devuelve una URL blob: que expo-file-system no lee.
  const bytes =
    Platform.OS === 'web'
      ? new Uint8Array(await (await fetch(uri)).arrayBuffer())
      : await new File(uri).bytes()
  if (/\.xlsx$/i.test(nombre)) {
    const { readSheet } = await import('read-excel-file/universal-single-thread')
    return readSheet(bytes)
  }
  if (/\.xls$/i.test(nombre)) {
    throw new Error('Los .xls viejos no se pueden leer: abrilo y guardalo como .xlsx o .csv.')
  }
  return leerCsv(decodificarTexto(bytes))
}

const CAMPOS: {
  clave: keyof Omit<Columnas, 'filaEncabezado'>
  etiqueta: string
  opcional?: boolean
}[] = [
  { clave: 'fecha', etiqueta: 'Columna de fecha' },
  { clave: 'descripcion', etiqueta: 'Columna de descripción' },
  { clave: 'monto', etiqueta: 'Columna de importe', opcional: true },
  { clave: 'debito', etiqueta: 'Columna de débito', opcional: true },
  { clave: 'credito', etiqueta: 'Columna de crédito', opcional: true },
]

/** F6 en el telefono: importar el CSV o Excel del banco o de la tarjeta. */
export default function PantallaImportar() {
  const c = useColores()
  const params = useLocalSearchParams<{ periodo?: string }>()
  const periodo = params.periodo ?? periodoActual()
  const { data: periodoData, isLoading } = usePeriodo(periodo)
  const { data: fondos } = useFondosMensuales(periodoData?.id)
  const { data: ingresosMes } = useIngresos(periodoData?.id)
  const { data: reglas } = useReglas()
  const { data: cuentas } = useSaldosCuentas()
  const { data: tarjetas } = useTarjetas()
  const importar = useImportarMovimientos()

  const [archivo, setArchivo] = useState<string | null>(null)
  const [tabla, setTabla] = useState<Tabla | null>(null)
  const [columnas, setColumnas] = useState<Columnas | null>(null)
  const [verColumnas, setVerColumnas] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [origen, setOrigen] = useState<Origen>('banco')
  const [cuentaId, setCuentaId] = useState('')
  const [tarjetaId, setTarjetaId] = useState('')
  const [cambios, setCambios] = useState<Record<number, Cambio>>({})
  const [editando, setEditando] = useState<number | null>(null)
  const sinFondos = useSinFondos()
  const [fondoEditando, setFondoEditando] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ gastos: number; ingresos: number } | null>(null)

  // Lo ya cargado en el mes, para no duplicar.
  const existentes = useMemo(() => {
    const claves = new Set<string>()
    for (const f of fondos ?? [])
      for (const cat of f.categorias_mensuales ?? [])
        for (const m of cat.movimientos ?? [])
          claves.add(
            claveMovimiento({
              fecha: m.fecha_transaccion,
              monto: m.monto,
              descripcion: m.descripcion ?? '',
            }),
          )
    for (const i of ingresosMes ?? [])
      claves.add(
        claveMovimiento({ fecha: i.fecha, monto: i.monto, descripcion: i.descripcion ?? '' }),
      )
    return claves
  }, [fondos, ingresosMes])

  const { filas, descartadas } = useMemo(() => {
    if (!tabla || !columnas) return { filas: [], descartadas: 0 }
    const r = armarFilas(tabla, columnas, origen === 'banco')
    return {
      descartadas: r.descartadas,
      filas: r.filas.map((f) => {
        const duplicado = existentes.has(claveMovimiento(f))
        const otroMes = f.fecha.slice(0, 7) !== periodo.slice(0, 7)
        const regla = f.tipo === 'gasto' ? buscarRegla(f.descripcion, reglas ?? []) : null
        const destino = regla ? categoriaDelMes(fondos, regla.categoria_plantilla_id) : null
        // Un resumen de tarjeta trae compras del mes anterior: se proponen igual.
        const incluirPorDefecto =
          f.tipo === 'gasto' && !duplicado && (origen === 'tarjeta' || !otroMes)
        const cambio = cambios[f.fila] ?? {}
        return {
          ...f,
          duplicado,
          otroMes,
          incluir: cambio.incluir ?? incluirPorDefecto,
          categoria: cambio.categoria ?? destino?.categoria_mensual_id ?? '',
        }
      }),
    }
  }, [tabla, columnas, origen, existentes, periodo, reglas, fondos, cambios])

  if (isLoading) return <Cargando />
  if (!periodoData) {
    return (
      <Formulario>
        <Texto>Primero armá {formatMonthLabel(periodo)} desde la pantalla del mes.</Texto>
      </Formulario>
    )
  }
  if (periodoData.estado === 'cerrado') {
    return (
      <Formulario>
        <Texto>El mes está cerrado: no se puede importar.</Texto>
      </Formulario>
    )
  }

  const nombreCategoria = (id: string) => {
    for (const f of fondos ?? [])
      for (const cat of f.categorias_mensuales ?? [])
        if (cat.id === id) return sinFondos ? cat.nombre : `${f.nombre} › ${cat.nombre}`
    return null
  }

  const elegirArchivo = async () => {
    setError(null)
    setResultado(null)
    const r = await DocumentPicker.getDocumentAsync({
      type: [
        'text/csv',
        'text/comma-separated-values',
        'text/plain',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel',
        // Algunos Android marcan el CSV como binario.
        'application/octet-stream',
      ],
      copyToCacheDirectory: true,
    })
    if (r.canceled || !r.assets?.[0]) return
    const a = r.assets[0]
    setCambios({})
    setEditando(null)
    setTabla(null)
    setColumnas(null)
    setArchivo(a.name)
    try {
      const t = await leerArchivo(a.name, a.uri)
      const col = detectarColumnas(t)
      setTabla(t)
      setColumnas(
        col ?? {
          filaEncabezado: 0,
          fecha: 0,
          descripcion: 1,
          monto: 2,
          debito: null,
          credito: null,
        },
      )
      setVerColumnas(!col)
      if (!col) setError('No reconocí las columnas: elegilas abajo.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const cambiar = (fila: number, dato: Cambio) =>
    setCambios((prev) => ({ ...prev, [fila]: { ...prev[fila], ...dato } }))
  const elegidas = filas.filter((f) => f.incluir)
  const sinCategoria = elegidas.filter((f) => f.tipo === 'gasto' && !f.categoria).length
  const total = elegidas.filter((f) => f.tipo === 'gasto').reduce((s, f) => s + f.monto, 0)
  const cuentasPesos = (cuentas ?? []).filter((x) => x.activa && x.moneda === 'ARS')
  const tarjetasActivas = (tarjetas ?? []).filter((t) => t.activa)
  const encabezados = tabla && columnas ? (tabla[columnas.filaEncabezado] ?? []) : []

  const guardar = () => {
    setError(null)
    const medio = origen === 'tarjeta' ? 'credito' : 'debito'
    importar.mutate(
      {
        gastos: elegidas
          .filter((f) => f.tipo === 'gasto')
          .map((f) => ({
            categoria_mensual_id: f.categoria,
            descripcion: f.descripcion,
            monto: f.monto,
            fecha_transaccion: f.fecha,
            medio_pago: medio,
            cuenta_id: origen === 'banco' ? cuentaId || null : null,
            tarjeta_id: origen === 'tarjeta' ? tarjetaId || null : null,
          })),
        ingresos: elegidas
          .filter((f) => f.tipo === 'ingreso')
          .map((f) => ({
            periodo_id: periodoData.id,
            descripcion: f.descripcion,
            monto: f.monto,
            fecha: f.fecha,
            cuenta_id: origen === 'banco' ? cuentaId || null : null,
          })),
      },
      {
        onSuccess: (r) => {
          setResultado(r)
          setTabla(null)
          setColumnas(null)
          setArchivo(null)
          setCambios({})
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Formulario>
      <Texto tenue>Al mes de {formatMonthLabel(periodo)}.</Texto>
      {resultado && (
        <Texto
          style={{ color: c.okTexto, backgroundColor: c.okFondo, padding: 12, borderRadius: 8 }}
        >
          Listo: se importaron {resultado.gastos} gastos y {resultado.ingresos} ingresos.
        </Texto>
      )}

      <Campo etiqueta="¿De dónde sale el archivo?">
        <Chips
          etiquetaAccesible="Origen del archivo"
          opciones={[
            { valor: 'banco', etiqueta: 'Banco o billetera' },
            { valor: 'tarjeta', etiqueta: 'Resumen de tarjeta' },
          ]}
          valor={origen}
          onCambio={(v) => setOrigen(v as Origen)}
        />
      </Campo>
      <Texto variante="chico" tenue>
        {origen === 'banco'
          ? 'En el extracto del banco los gastos vienen en negativo.'
          : 'En el resumen de la tarjeta los gastos vienen en positivo. Las cuotas que ya cargaste en Tarjetas se cobran solas: destildalas para no duplicarlas.'}
      </Texto>
      {origen === 'banco' && cuentasPesos.length > 0 && (
        <Campo etiqueta="Cuenta">
          <Chips
            etiquetaAccesible="Cuenta"
            opciones={[
              { valor: '', etiqueta: 'Sin cuenta' },
              ...cuentasPesos.map((x) => ({ valor: x.id ?? '', etiqueta: x.nombre ?? '' })),
            ]}
            valor={cuentaId}
            onCambio={setCuentaId}
          />
        </Campo>
      )}
      {origen === 'tarjeta' && tarjetasActivas.length > 0 && (
        <Campo etiqueta="Tarjeta">
          <Chips
            etiquetaAccesible="Tarjeta"
            opciones={[
              { valor: '', etiqueta: 'Sin elegir' },
              ...tarjetasActivas.map((t) => ({ valor: t.id, etiqueta: t.nombre })),
            ]}
            valor={tarjetaId}
            onCambio={setTarjetaId}
          />
        </Campo>
      )}

      <Boton
        secundario
        titulo={archivo ?? 'Elegir archivo CSV o Excel (.xlsx)'}
        onPress={elegirArchivo}
      />
      <MensajeError>{error}</MensajeError>

      {columnas && (
        <Pressable accessibilityRole="button" onPress={() => setVerColumnas((v) => !v)}>
          <Texto style={{ textDecorationLine: 'underline' }}>
            {verColumnas ? 'Ocultar columnas' : 'Cambiar qué columna es cada dato'}
          </Texto>
        </Pressable>
      )}
      {columnas &&
        verColumnas &&
        CAMPOS.map((campo) => (
          <Campo key={campo.clave} etiqueta={campo.etiqueta}>
            <Chips
              etiquetaAccesible={campo.etiqueta}
              opciones={[
                ...(campo.opcional ? [{ valor: '', etiqueta: '(ninguna)' }] : []),
                ...encabezados.map((h, i) => ({
                  valor: String(i),
                  etiqueta: String(h || `Columna ${i + 1}`),
                })),
              ]}
              valor={columnas[campo.clave] === null ? '' : String(columnas[campo.clave])}
              onCambio={(v) =>
                setColumnas((col) => col && { ...col, [campo.clave]: v === '' ? null : Number(v) })
              }
            />
          </Campo>
        ))}

      {tabla && (
        <>
          <Texto variante="chico" tenue>
            {filas.length} movimientos leídos
            {descartadas ? `, ${descartadas} filas sin fecha o importe ignoradas` : ''}. La
            categoría sale de tus reglas; los ya cargados y los de otro mes vienen destildados. Tocá
            un movimiento para incluirlo o sacarlo.
          </Texto>
          {filas.map((f) => (
            <Tarjeta key={f.fila}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: f.incluir }}
                accessibilityLabel={`Importar ${f.descripcion}`}
                onPress={() => cambiar(f.fila, { incluir: !f.incluir })}
                style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 4,
                    borderWidth: 2,
                    borderColor: f.incluir ? c.primario : c.borde,
                    backgroundColor: f.incluir ? c.primario : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {f.incluir && <Texto style={{ color: c.sobrePrimario, fontSize: 13 }}>✓</Texto>}
                </View>
                <View style={{ flex: 1, opacity: f.incluir ? 1 : 0.55 }}>
                  <Texto numberOfLines={2}>{f.descripcion}</Texto>
                  <Texto variante="chico" tenue>
                    {formatDate(f.fecha)}
                    {f.duplicado ? ' · ya cargado' : ''}
                    {f.otroMes ? ' · otro mes' : ''}
                  </Texto>
                </View>
                <Texto style={{ color: f.tipo === 'ingreso' ? c.okTexto : c.texto }}>
                  {f.tipo === 'ingreso' ? '+' : ''}
                  {formatCurrency(f.monto)}
                </Texto>
              </Pressable>
              {f.tipo === 'ingreso' ? (
                <Texto variante="chico" tenue>
                  Ingreso del mes
                </Texto>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${sinFondos ? 'Tag' : 'Categoría'} de ${f.descripcion}`}
                  onPress={() => {
                    setEditando(editando === f.fila ? null : f.fila)
                    setFondoEditando(null)
                  }}
                >
                  <Texto
                    variante="chico"
                    style={{
                      color: f.categoria || !f.incluir ? c.textoSuave : c.errorTexto,
                      textDecorationLine: 'underline',
                    }}
                  >
                    {nombreCategoria(f.categoria) ??
                      (sinFondos ? 'Elegí el tag' : 'Elegí la categoría')}
                  </Texto>
                </Pressable>
              )}
              {editando === f.fila && sinFondos && (
                <Chips
                  etiquetaAccesible="Tag"
                  opciones={tagsDelMes(fondos, f.categoria).map((t) => ({
                    valor: t.id,
                    etiqueta: t.etiqueta,
                  }))}
                  valor={f.categoria}
                  onCambio={(v) => {
                    cambiar(f.fila, { categoria: v, incluir: true })
                    setEditando(null)
                  }}
                />
              )}
              {editando === f.fila && !sinFondos && (
                <>
                  <Chips
                    etiquetaAccesible="Fondo"
                    opciones={fondosVigentes(fondos).map((fo) => ({
                      valor: fo.id,
                      etiqueta: fo.nombre,
                    }))}
                    valor={
                      fondoEditando ??
                      (fondos ?? []).find((fo) =>
                        (fo.categorias_mensuales ?? []).some((x) => x.id === f.categoria),
                      )?.id ??
                      ''
                    }
                    onCambio={setFondoEditando}
                  />
                  {(() => {
                    const fondoId =
                      fondoEditando ??
                      (fondos ?? []).find((fo) =>
                        (fo.categorias_mensuales ?? []).some((x) => x.id === f.categoria),
                      )?.id
                    const fondo = (fondos ?? []).find((fo) => fo.id === fondoId)
                    if (!fondo) return null
                    return (
                      <Chips
                        etiquetaAccesible="Categoría"
                        opciones={(fondo.categorias_mensuales ?? []).map((x) => ({
                          valor: x.id,
                          etiqueta: x.nombre,
                        }))}
                        valor={f.categoria}
                        onCambio={(v) => {
                          cambiar(f.fila, { categoria: v, incluir: true })
                          setEditando(null)
                        }}
                      />
                    )
                  })()}
                </>
              )}
            </Tarjeta>
          ))}
          <Texto>
            {elegidas.length} elegidos · gastos por {formatCurrency(total)}
          </Texto>
          {sinCategoria > 0 && (
            <Texto style={{ color: c.errorTexto }}>
              {sinCategoria === 1
                ? `Falta 1 ${sinFondos ? 'tag' : 'categoría'}`
                : `Faltan ${sinCategoria} ${sinFondos ? 'tags' : 'categorías'}`}
            </Texto>
          )}
          <Boton
            titulo={importar.isPending ? 'Importando...' : `Importar ${elegidas.length}`}
            desactivado={!elegidas.length || sinCategoria > 0 || importar.isPending}
            onPress={guardar}
          />
        </>
      )}
    </Formulario>
  )
}
