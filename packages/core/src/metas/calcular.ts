/** F3: cuanto falta para una meta de ahorro y cuanto conviene aportar por mes. */

export interface EstadoMeta {
  objetivo: number
  acumulado: number
  faltan: number
  /** 0 a 100. */
  porcentaje: number
  alcanzada: boolean
  /** Meses que quedan despues del actual hasta el mes de la meta (null sin fecha). */
  mesesRestantes: number | null
  /** Aporte mensual para llegar a tiempo (null sin fecha o si ya se alcanzo). */
  aporteSugerido: number | null
  /** La fecha ya paso y no se llego. */
  vencida: boolean
  /** Meses para llegar aportando lo que el fondo recibe por mes (null si no recibe nada). */
  mesesAlRitmo: number | null
}

function indiceMes(fecha: string): number {
  const [anio, mes] = fecha.split('-').map(Number)
  return anio * 12 + (mes - 1)
}

export function calcularMeta(datos: {
  objetivo: number
  acumulado: number
  fecha?: string | null
  aporteMensual?: number | null
  hoy: string
}): EstadoMeta {
  const objetivo = Number(datos.objetivo)
  const acumulado = Number(datos.acumulado)
  const faltan = Math.max(0, Math.round((objetivo - acumulado) * 100) / 100)
  const alcanzada = faltan === 0
  const porcentaje = objetivo > 0 ? Math.min(100, Math.max(0, (acumulado / objetivo) * 100)) : 0

  let mesesRestantes: number | null = null
  let aporteSugerido: number | null = null
  let vencida = false
  if (datos.fecha) {
    // El aporte del mes actual ya esta contado en lo acumulado.
    mesesRestantes = Math.max(0, indiceMes(datos.fecha) - indiceMes(datos.hoy))
    if (!alcanzada) {
      if (mesesRestantes === 0) {
        vencida = datos.fecha < datos.hoy
        aporteSugerido = faltan
      } else {
        aporteSugerido = Math.ceil((faltan / mesesRestantes) * 100) / 100
      }
    }
  }

  const aporte = Number(datos.aporteMensual ?? 0)
  const mesesAlRitmo = alcanzada ? 0 : aporte > 0 ? Math.ceil(faltan / aporte) : null

  return {
    objetivo,
    acumulado,
    faltan,
    porcentaje,
    alcanzada,
    mesesRestantes,
    aporteSugerido,
    vencida,
    mesesAlRitmo,
  }
}
