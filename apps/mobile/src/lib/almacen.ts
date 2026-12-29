import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import {
  crearAlmacenCifrado,
  crearObtenerCifrador,
  type Almacen,
  type Cifrador,
} from './almacenCifrado'
import { CLAVE_PENDIENTES } from './cola'

export const CLAVE_ULTIMO_GASTO = 'finanzasjg:ultimo-gasto'

const CLAVE_CIFRADO = 'finanzasjg.clave-cifrado'

const OPCIONES_CLAVE: SecureStore.SecureStoreOptions = {
  // En iPhone la clave no sale del equipo, ni siquiera en una copia de seguridad.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
}

const aBytes = (texto: string) => new TextEncoder().encode(texto)

/** AES-256-GCM con el cifrado nativo del telefono. */
async function importar(claveBase64: string): Promise<Cifrador> {
  const clave = await Crypto.AESEncryptionKey.import(claveBase64, 'base64')
  return {
    async cifrar(texto, contexto) {
      const sellado = await Crypto.aesEncryptAsync(aBytes(texto), clave, {
        additionalData: aBytes(contexto),
      })
      return sellado.combined('base64')
    },
    async descifrar(cifrado, contexto) {
      const bytes = await Crypto.aesDecryptAsync(
        Crypto.AESSealedData.fromCombined(cifrado),
        clave,
        { output: 'bytes', additionalData: aBytes(contexto) },
      )
      return new TextDecoder('utf-8').decode(bytes)
    },
  }
}

const cifrado = crearAlmacenCifrado({
  base: AsyncStorage,
  obtenerCifrador: crearObtenerCifrador({
    leer: () => SecureStore.getItemAsync(CLAVE_CIFRADO, OPCIONES_CLAVE),
    guardar: (clave) => SecureStore.setItemAsync(CLAVE_CIFRADO, clave, OPCIONES_CLAVE),
    generar: async () => (await Crypto.AESEncryptionKey.generate()).encoded('base64'),
    importar,
  }),
})

/**
 * Donde va todo lo del usuario que queda en el telefono: la sesion, la copia
 * para usar la app sin conexion, los gastos pendientes y el ultimo gasto. Los
 * datos van cifrados en AsyncStorage y la clave en el almacen seguro del sistema
 * (Keystore / Keychain), que no se usa para los datos porque es para valores chicos.
 *
 * La version web solo se usa para pruebas y no tiene almacen seguro.
 */
export const almacen: Almacen = Platform.OS === 'web' ? AsyncStorage : cifrado

// La sesion y las consultas se leen al abrir la app, y con eso se cifra lo que
// dejo una version anterior. Estos dos podrian tardar en leerse: se hace ahora.
if (Platform.OS !== 'web') {
  for (const clave of [CLAVE_PENDIENTES, CLAVE_ULTIMO_GASTO]) {
    almacen.getItem(clave).catch(() => undefined)
  }
}
