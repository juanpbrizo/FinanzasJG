import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  crearAlmacenCifrado,
  crearObtenerCifrador,
  PREFIJO,
  type Almacen,
  type Cifrador,
} from './almacenCifrado'

const { subtle } = globalThis.crypto
const base64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const deBase64 = (texto: string) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0))
const bytes = (texto: string) => new TextEncoder().encode(texto)

/** AES-GCM de verdad, con el mismo formato que expo-crypto (IV + cifrado + tag). */
async function importar(claveBase64: string): Promise<Cifrador> {
  const clave = await subtle.importKey('raw', deBase64(claveBase64), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
  return {
    async cifrar(texto, contexto) {
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
      const algoritmo = { name: 'AES-GCM', iv, additionalData: bytes(contexto) }
      const cifrado = await subtle.encrypt(algoritmo, clave, bytes(texto))
      return base64(new Uint8Array([...iv, ...new Uint8Array(cifrado)]))
    },
    async descifrar(cifrado, contexto) {
      const todo = deBase64(cifrado)
      const algoritmo = {
        name: 'AES-GCM',
        iv: todo.subarray(0, 12),
        additionalData: bytes(contexto),
      }
      return new TextDecoder().decode(await subtle.decrypt(algoritmo, clave, todo.subarray(12)))
    },
  }
}

const disco = new Map<string, string>()
const base: Almacen = {
  getItem: async (c) => disco.get(c) ?? null,
  setItem: async (c, v) => void disco.set(c, v),
  removeItem: async (c) => void disco.delete(c),
}

let claveSegura: string | null
const leer = vi.fn(async () => claveSegura)
const guardar = vi.fn(async (clave: string) => {
  claveSegura = clave
})
const generar = vi.fn(async () => base64(globalThis.crypto.getRandomValues(new Uint8Array(32))))

/** Cada llamada equivale a abrir la app de nuevo: nada queda en memoria. */
const abrirApp = () =>
  crearAlmacenCifrado({
    base,
    obtenerCifrador: crearObtenerCifrador({ leer, guardar, generar, importar }),
  })

beforeEach(() => {
  disco.clear()
  claveSegura = null
  vi.clearAllMocks()
})

const SESION = JSON.stringify({ token: 'secreto', nombre: 'Ñandú 💸' })

describe('almacen cifrado', () => {
  it('guarda cifrado y lo lee al volver a abrir la app', async () => {
    await abrirApp().setItem('sesion', SESION)
    expect(disco.get('sesion')).toMatch(new RegExp(`^${PREFIJO}`))
    expect(disco.get('sesion')).not.toContain('secreto')
    expect(await abrirApp().getItem('sesion')).toBe(SESION)
  })

  it('devuelve null si no hay nada, sin crear una clave', async () => {
    expect(await abrirApp().getItem('sesion')).toBeNull()
    expect(generar).not.toHaveBeenCalled()
  })

  it('lee lo que guardo una version anterior y lo deja cifrado', async () => {
    disco.set('sesion', SESION)
    expect(await abrirApp().getItem('sesion')).toBe(SESION)
    expect(disco.get('sesion')).toMatch(new RegExp(`^${PREFIJO}`))
    expect(await abrirApp().getItem('sesion')).toBe(SESION)
  })

  it('no pierde lo de la version anterior si todavia no se puede cifrar', async () => {
    disco.set('sesion', SESION)
    guardar.mockRejectedValueOnce(new Error('almacen seguro ocupado'))
    expect(await abrirApp().getItem('sesion')).toBe(SESION)
    expect(disco.get('sesion')).toBe(SESION)
  })

  it('crea una sola clave aunque se guarden varias cosas a la vez', async () => {
    const almacen = abrirApp()
    await Promise.all(['a', 'b', 'c'].map((c) => almacen.setItem(c, c)))
    expect(generar).toHaveBeenCalledTimes(1)
    const otra = abrirApp()
    expect(await Promise.all(['a', 'b', 'c'].map((c) => otra.getItem(c)))).toEqual(['a', 'b', 'c'])
  })

  it('no guarda nada si la clave no quedo guardada', async () => {
    guardar.mockRejectedValueOnce(new Error('sin espacio'))
    const almacen = abrirApp()
    await expect(almacen.setItem('sesion', SESION)).rejects.toThrow('sin espacio')
    expect(disco.size).toBe(0)
    await almacen.setItem('sesion', SESION)
    expect(await abrirApp().getItem('sesion')).toBe(SESION)
  })

  it('si se perdio la clave cuenta como vacio y se puede volver a guardar', async () => {
    await abrirApp().setItem('sesion', SESION)
    claveSegura = null
    const almacen = abrirApp()
    expect(await almacen.getItem('sesion')).toBeNull()
    await almacen.setItem('sesion', '"nueva"')
    expect(await abrirApp().getItem('sesion')).toBe('"nueva"')
  })

  it('si el almacen seguro falla rechaza, y al reintentar lee bien', async () => {
    await abrirApp().setItem('sesion', SESION)
    const almacen = abrirApp()
    leer.mockRejectedValueOnce(new Error('telefono bloqueado'))
    await expect(almacen.getItem('sesion')).rejects.toThrow('telefono bloqueado')
    expect(await almacen.getItem('sesion')).toBe(SESION)
    expect(generar).toHaveBeenCalledTimes(1)
  })

  it('no acepta un valor alterado ni copiado de otra clave', async () => {
    await abrirApp().setItem('sesion', SESION)
    const cifrado = disco.get('sesion') as string
    disco.set('otra', cifrado)
    const cambiado = cifrado[30] === 'A' ? 'B' : 'A'
    disco.set('sesion', cifrado.slice(0, 30) + cambiado + cifrado.slice(31))
    expect(await abrirApp().getItem('otra')).toBeNull()
    expect(await abrirApp().getItem('sesion')).toBeNull()
  })

  it('respeta el orden aunque el primer cifrado tarde mas', async () => {
    let soltar = () => {}
    const demora = new Promise<void>((listo) => {
      soltar = listo
    })
    const cifrador: Cifrador = {
      cifrar: async (texto) => {
        if (texto === 'viejo') await demora
        return texto
      },
      descifrar: async (cifrado) => cifrado,
    }
    const almacen = crearAlmacenCifrado({ base, obtenerCifrador: async () => cifrador })
    const guardados = [almacen.setItem('a', 'viejo'), almacen.setItem('a', 'nuevo')]
    const borrado = [almacen.setItem('b', 'viejo'), almacen.removeItem('b')]
    soltar()
    await Promise.all([...guardados, ...borrado])
    expect(await almacen.getItem('a')).toBe('nuevo')
    expect(disco.has('b')).toBe(false)
  })
})
