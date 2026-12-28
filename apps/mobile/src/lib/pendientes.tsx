import NetInfo from '@react-native-community/netinfo'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AppState } from 'react-native'
import { crearGasto, type DatosGasto } from '@finanzasjg/core/presupuesto/api'
import { almacen } from './almacen'
import { CLAVE_PENDIENTES, nuevoPendiente, procesarCola, type GastoPendiente } from './cola'
import { useAuth } from './auth'
import { queryClient } from './queryClient'

const CLAVE = CLAVE_PENDIENTES

interface EstadoPendientes {
  pendientes: GastoPendiente[]
  sincronizando: boolean
  agregar: (datos: DatosGasto, etiqueta: string) => Promise<void>
  descartar: (idLocal: string) => Promise<void>
  sincronizar: () => Promise<void>
}

const Contexto = createContext<EstadoPendientes | null>(null)

/** Rechaza si no se puede leer: tomarlo como vacio haria pisar gastos sin subir. */
async function leer(): Promise<GastoPendiente[]> {
  const valor = await almacen.getItem(CLAVE)
  try {
    return valor ? (JSON.parse(valor) as GastoPendiente[]) : []
  } catch {
    return []
  }
}

async function guardar(cola: GastoPendiente[]) {
  await almacen.setItem(CLAVE, JSON.stringify(cola))
}

/**
 * Gastos cargados sin conexion (N4). Se guardan en el telefono y se suben solos
 * al volver la red o al abrir la app.
 */
export function PendientesProvider({ children }: { children: ReactNode }) {
  const [pendientes, setPendientes] = useState<GastoPendiente[]>([])
  const [sincronizando, setSincronizando] = useState(false)
  const enCurso = useRef(false)
  const { session } = useAuth()
  const hayUsuario = !!session

  const sincronizar = useCallback(async () => {
    // Sin sesion no se sube nada: se espera a que vuelva a ingresar.
    if (enCurso.current || !hayUsuario) return
    enCurso.current = true
    try {
      // Si no se pudo leer, se reintenta al volver la red o al volver a la app.
      const cola = await leer().catch(() => null)
      if (!cola) return
      if (!cola.some((p) => !p.error)) {
        setPendientes(cola)
        return
      }
      setSincronizando(true)
      const { restantes, enviados } = await procesarCola(cola, crearGasto)
      // Se relee por si se agrego algo mientras se subia.
      const actual = await leer()
      const procesados = new Set(cola.map((p) => p.idLocal))
      const nueva = [...restantes, ...actual.filter((p) => !procesados.has(p.idLocal))]
      await guardar(nueva)
      setPendientes(nueva)
      if (enviados > 0) {
        queryClient.invalidateQueries({ queryKey: ['resumen'] })
        queryClient.invalidateQueries({ queryKey: ['fondos'] })
        queryClient.invalidateQueries({ queryKey: ['movimientos_periodo'] })
      }
    } finally {
      enCurso.current = false
      setSincronizando(false)
    }
  }, [hayUsuario])

  useEffect(() => {
    sincronizar()
    const quitarRed = NetInfo.addEventListener((estado) => {
      if (estado.isConnected && estado.isInternetReachable !== false) sincronizar()
    })
    const app = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') sincronizar()
    })
    return () => {
      quitarRed()
      app.remove()
    }
  }, [sincronizar])

  const valor = useMemo<EstadoPendientes>(
    () => ({
      pendientes,
      sincronizando,
      sincronizar,
      async agregar(datos, etiqueta) {
        const nueva = [...(await leer()), nuevoPendiente(datos, etiqueta)]
        await guardar(nueva)
        setPendientes(nueva)
      },
      async descartar(idLocal) {
        const nueva = (await leer()).filter((p) => p.idLocal !== idLocal)
        await guardar(nueva)
        setPendientes(nueva)
      },
    }),
    [pendientes, sincronizando, sincronizar],
  )

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function usePendientes() {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('usePendientes fuera de PendientesProvider')
  return ctx
}
