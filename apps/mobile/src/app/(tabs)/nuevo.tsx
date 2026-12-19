import { Redirect } from 'expo-router'

/**
 * Lugar del botón + central de la barra de abajo. El botón abre la carga de
 * gasto directamente; esta pantalla solo existe por si se navega acá.
 */
export default function Nuevo() {
  return <Redirect href="/gasto" />
}
