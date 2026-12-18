import { Alert, Platform } from 'react-native'

/**
 * Pide confirmacion antes de una accion que no se deshace.
 * En la version web de la app Alert no muestra nada, asi que usa confirm().
 */
export function confirmar(
  titulo: string,
  mensaje: string,
  textoAceptar = 'Aceptar',
): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(globalThis.confirm?.(`${titulo}\n\n${mensaje}`) ?? false)
  }
  return new Promise((resolver) => {
    Alert.alert(
      titulo,
      mensaje,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolver(false) },
        { text: textoAceptar, style: 'destructive', onPress: () => resolver(true) },
      ],
      { cancelable: true, onDismiss: () => resolver(false) },
    )
  })
}
