import { Platform } from 'react-native'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** Crea un archivo de texto y abre el menú para guardarlo o mandarlo. */
export async function compartirArchivo(nombre: string, contenido: string, mimeType: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([contenido], { type: mimeType }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = nombre
    enlace.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este teléfono no permite compartir archivos.')
  }
  const archivo = new File(Paths.cache, nombre)
  archivo.create({ overwrite: true })
  try {
    archivo.write(contenido)
    await Sharing.shareAsync(archivo.uri, { mimeType, dialogTitle: nombre })
  } catch (e) {
    archivo.delete()
    throw e
  }
}
