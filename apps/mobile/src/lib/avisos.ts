import * as Notifications from 'expo-notifications'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { cruceDeUmbral, type FondoConMovimientos } from '@finanzasjg/core/presupuesto/estadoFondo'
import { leerPreferencias } from './preferencias'

// Con la app abierta tambien se muestra el aviso arriba.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
})

export async function pedirPermisoAvisos(): Promise<boolean> {
  const actual = await Notifications.getPermissionsAsync()
  if (actual.granted) return true
  if (!actual.canAskAgain) return false
  const pedido = await Notifications.requestPermissionsAsync()
  return pedido.granted
}

/**
 * N1: si el gasto recien cargado hace que el fondo llegue al 80 % o se pase,
 * muestra una notificacion. Avisa solo al cruzar el umbral, no en cada gasto.
 */
export async function avisarSiCruzaUmbral(
  fondo: (FondoConMovimientos & { nombre: string }) | null | undefined,
  monto: number,
) {
  if (!fondo) return
  const cruce = cruceDeUmbral(fondo, monto)
  if (!cruce) return
  const { avisosPresupuesto } = await leerPreferencias()
  if (!avisosPresupuesto || !(await pedirPermisoAvisos())) return

  const excedido = cruce.nivel === 'excedido'
  await Notifications.scheduleNotificationAsync({
    content: {
      title: excedido
        ? `Te pasaste en ${fondo.nombre}`
        : `${fondo.nombre} al ${Math.round(cruce.porcentaje)} %`,
      body: excedido
        ? `Gastaste ${formatCurrency(cruce.gastado)} de ${formatCurrency(cruce.presupuesto)}.`
        : `Te quedan ${formatCurrency(cruce.disponible)} este mes.`,
    },
    trigger: null,
  })
}
