import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Redirect } from 'expo-router'
import { desplazarPeriodo, formatMonthLabel, periodoActual } from '@finanzasjg/core/formatters'
import {
  useBorrarSalarioAnterior,
  useEvolucionIngresos,
  useGuardarSalarioAnterior,
  useSalariosAnteriores,
} from '@finanzasjg/core/ingresos/hooks'
import { formatEnMoneda, type Moneda } from '@finanzasjg/core/moneda/cotizaciones'
import { useAviso } from '../componentes/Aviso'
import { CampoMes } from '../componentes/CampoFecha'
import { Formulario, MensajeError, MontoPrincipal } from '../componentes/Formulario'
import { Segmentado } from '../componentes/Segmentado'
import { Boton, Cargando, Separador, Tarjeta, Texto } from '../componentes/ui'
import { useAuth } from '../lib/auth'
import { leerMonto } from '../lib/monto'
import { useColores } from '../lib/tema'

/** Salarios de antes de usar la app: solo sirven para la evolución. */
export default function PantallaSalarioAnterior() {
  const { session } = useAuth()
  const { calculo, cargando } = useEvolucionIngresos(null, 'mep')
  if (!session) return <Redirect href="/login" />
  if (cargando) return <Cargando />

  const conSalario = (calculo?.todos ?? []).filter(
    (m) => m.salario !== null || m.salarioUsd !== null,
  )
  return (
    <FormularioSalario
      mesInicial={desplazarPeriodo(conSalario[0]?.periodo ?? periodoActual(), -1).slice(0, 7)}
      propios={conSalario.filter((m) => !m.soloHistoria).map((m) => m.periodo)}
    />
  )
}

function FormularioSalario({ mesInicial, propios }: { mesInicial: string; propios: string[] }) {
  const c = useColores()
  const avisar = useAviso()
  const { data: anteriores } = useSalariosAnteriores()
  const guardarSalario = useGuardarSalarioAnterior()
  const borrar = useBorrarSalarioAnterior()
  const [mes, setMes] = useState(mesInicial)
  const [monto, setMonto] = useState('')
  const [moneda, setMoneda] = useState<Moneda>('ARS')
  const [error, setError] = useState<string | null>(null)

  const guardar = async () => {
    setError(null)
    if (propios.includes(`${mes}-01`)) {
      return setError('Ese mes ya tiene un ingreso fijo cargado. Se cambia desde el mes.')
    }
    try {
      await guardarSalario.mutateAsync({
        periodo: `${mes}-01`,
        monto: leerMonto(monto),
        moneda,
      })
      avisar(`Guardado: ${formatMonthLabel(`${mes}-01`)}`)
      // Queda listo para cargar el mes anterior a ese.
      setMes(desplazarPeriodo(`${mes}-01`, -1).slice(0, 7))
      setMonto('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Formulario
      pie={
        <>
          <MensajeError>{error}</MensajeError>
          <Boton
            titulo={guardarSalario.isPending ? 'Guardando…' : 'Agregar salario'}
            desactivado={guardarSalario.isPending}
            onPress={guardar}
          />
        </>
      }
    >
      <Texto tenue>
        Solo se usan en la evolución de tu salario: no cambian tu plata disponible.
      </Texto>
      <CampoMes obligatorio etiqueta="Mes" value={mes} onChange={setMes} />
      <MontoPrincipal
        etiqueta={moneda === 'USD' ? 'Salario en dólares' : 'Salario'}
        value={monto}
        onChangeText={setMonto}
        placeholder="0"
        accion={
          <Segmentado
            compacto
            etiquetaAccesible="Moneda"
            opciones={[
              { valor: 'ARS', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
            valor={moneda}
            onCambio={setMoneda}
          />
        }
      />
      {!!anteriores?.length && (
        <Tarjeta>
          {anteriores.map((s, i) => (
            <View key={s.periodo} style={{ gap: 10 }}>
              {i > 0 && <Separador />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Texto variante="chico" tenue>
                    {formatMonthLabel(s.periodo)}
                  </Texto>
                  <Texto style={{ fontWeight: '700' }}>{formatEnMoneda(s.moneda, s.monto)}</Texto>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Borrar el salario de ${formatMonthLabel(s.periodo)}`}
                  hitSlop={12}
                  disabled={borrar.isPending}
                  onPress={() => borrar.mutate(s.periodo, { onError: (e) => setError(e.message) })}
                >
                  <Texto style={{ color: c.errorTexto, fontWeight: '700', fontSize: 14 }}>
                    Borrar
                  </Texto>
                </Pressable>
              </View>
            </View>
          ))}
        </Tarjeta>
      )}
    </Formulario>
  )
}
