import { router } from 'expo-router'

/** Cierra la pantalla. Si se entró directo (acceso rápido), va al inicio. */
export function volver() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}
