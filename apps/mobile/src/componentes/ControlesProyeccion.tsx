import { formatMonthLabel } from '@finanzasjg/core/formatters'
import {
  CAPITALIZACIONES,
  PLAZOS,
  type Capitalizacion,
} from '@finanzasjg/core/inversiones/calcular'
import type { useDescontarInflacion } from '@finanzasjg/core/inversiones/hooks'
import { Chips } from './Chips'
import { CampoTexto, MensajeError } from './Formulario'
import { Campo, Interruptor, Texto } from './ui'

/** Años que muestra el gráfico. */
export function Plazos({ anios, onCambio }: { anios: number; onCambio: (n: number) => void }) {
  return (
    <Chips
      deslizar
      etiquetaAccesible="Plazo"
      opciones={PLAZOS.map((n) => ({ valor: String(n), etiqueta: `${n} años` }))}
      valor={String(anios)}
      onCambio={(v) => onCambio(Number(v))}
    />
  )
}

export function CampoCapitalizacion({
  valor,
  onCambio,
}: {
  valor: Capitalizacion
  onCambio: (valor: Capitalizacion) => void
}) {
  return (
    <Campo etiqueta="Cada cuánto se suma el interés">
      <Chips
        etiquetaAccesible="Cada cuánto se suma el interés"
        opciones={CAPITALIZACIONES.map(([meses, etiqueta]) => ({
          valor: String(meses),
          etiqueta,
        }))}
        valor={String(valor)}
        onCambio={(v) => onCambio(Number(v) as Capitalizacion)}
      />
    </Campo>
  )
}

/** Descontar la inflación: propone la del último año y se puede cambiar. */
export function ControlInflacion({
  inflacion,
}: {
  inflacion: ReturnType<typeof useDescontarInflacion>
}) {
  return (
    <>
      <Interruptor
        titulo="Descontar la inflación"
        detalle="Muestra los montos en plata de hoy"
        valor={inflacion.activa}
        onCambio={inflacion.setActiva}
      />
      {inflacion.activa && (
        <>
          <CampoTexto
            etiqueta="Inflación por año (%)"
            keyboardType="decimal-pad"
            value={inflacion.texto}
            onChangeText={inflacion.setTexto}
          />
          <Texto variante="chico" tenue>
            {inflacion.cargando && 'Buscando la inflación publicada…'}
            {inflacion.sinDatos && 'No se pudo bajar la inflación: escribila vos.'}
            {!!inflacion.ultimoMes &&
              `Se propone la de los últimos 12 meses de ${inflacion.fuente}, hasta ${formatMonthLabel(`${inflacion.ultimoMes}-01`)}.`}
          </Texto>
          <MensajeError>{inflacion.error}</MensajeError>
        </>
      )}
    </>
  )
}
