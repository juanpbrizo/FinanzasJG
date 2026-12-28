/** Lo minimo de AsyncStorage que usan Supabase, React Query y la app. */
export interface Almacen {
  getItem(clave: string): Promise<string | null>
  setItem(clave: string, valor: string): Promise<void>
  removeItem(clave: string): Promise<void>
}

export interface Cifrador {
  /** `contexto` queda autenticado: un valor copiado a otra clave no se descifra. */
  cifrar(texto: string, contexto: string): Promise<string>
  descifrar(cifrado: string, contexto: string): Promise<string>
}

interface Opciones {
  base: Almacen
  /**
   * Trae el cifrador con la clave del telefono. Si no hay clave la crea solo con
   * `crear`; sin eso devuelve null. Rechaza si el almacen seguro no responde.
   */
  obtenerCifrador: (crear: boolean) => Promise<Cifrador | null>
}

/** Marca los valores cifrados. Los de versiones anteriores son JSON y no la tienen. */
export const PREFIJO = 'cif1:'

/**
 * Almacen que cifra cada valor antes de guardarlo.
 *
 * - Lo que guardo una version anterior sin cifrar se lee igual y se cifra ahi mismo.
 * - Si el valor no se puede descifrar (se perdio la clave) cuenta como vacio.
 * - Si el almacen seguro falla, la lectura rechaza en vez de decir "vacio": asi
 *   nadie pisa datos que en el proximo intento se pueden leer.
 */
export function crearAlmacenCifrado({ base, obtenerCifrador }: Opciones): Almacen {
  // Cifrar es asincronico: sin una fila por clave, un guardado viejo podria
  // terminar despues que uno nuevo, o despues de borrar al cerrar la sesion.
  const filas = new Map<string, Promise<unknown>>()

  function enFila<T>(clave: string, tarea: () => Promise<T>): Promise<T> {
    const turno = (filas.get(clave) ?? Promise.resolve()).then(tarea, tarea)
    filas.set(clave, turno)
    const liberar = () => {
      if (filas.get(clave) === turno) filas.delete(clave)
    }
    turno.then(liberar, liberar)
    return turno
  }

  async function guardar(clave: string, valor: string) {
    const cifrador = await obtenerCifrador(true)
    if (!cifrador) throw new Error('No se pudo crear la clave de cifrado.')
    await base.setItem(clave, PREFIJO + (await cifrador.cifrar(valor, clave)))
  }

  return {
    getItem: (clave) =>
      enFila(clave, async () => {
        const guardado = await base.getItem(clave)
        if (guardado === null) return null
        if (!guardado.startsWith(PREFIJO)) {
          // Si no se puede cifrar ahora, se reintenta en la proxima lectura.
          await guardar(clave, guardado).catch(() => undefined)
          return guardado
        }
        const cifrador = await obtenerCifrador(false)
        if (!cifrador) return null
        return cifrador.descifrar(guardado.slice(PREFIJO.length), clave).catch(() => null)
      }),
    setItem: (clave, valor) => enFila(clave, () => guardar(clave, valor)),
    removeItem: (clave) => enFila(clave, () => base.removeItem(clave)),
  }
}

interface ClaveSegura {
  leer: () => Promise<string | null>
  guardar: (clave: string) => Promise<void>
  generar: () => Promise<string>
  importar: (clave: string) => Promise<Cifrador>
}

/**
 * Lee la clave una sola vez y la deja en memoria. Los pedidos van de a uno para
 * que dos guardados simultaneos no creen dos claves distintas.
 */
export function crearObtenerCifrador({ leer, guardar, generar, importar }: ClaveSegura) {
  let cifrador: Cifrador | null = null
  let anterior: Promise<unknown> = Promise.resolve()

  async function obtener(crear: boolean) {
    if (cifrador) return cifrador
    let clave = await leer()
    if (!clave) {
      if (!crear) return null
      clave = await generar()
      // Primero queda guardada: nunca se cifra con una clave que se pueda perder.
      await guardar(clave)
    }
    cifrador = await importar(clave)
    return cifrador
  }

  return (crear: boolean): Promise<Cifrador | null> => {
    const turno = anterior.then(
      () => obtener(crear),
      () => obtener(crear),
    )
    anterior = turno
    return turno
  }
}
