import { RefreshControl, ScrollView, View, useColorScheme } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { formatCurrency } from '@finanzasjg/core/formatters'
import { formatUsd } from '@finanzasjg/core/moneda/cotizaciones'
import { totalesPorMoneda } from '@finanzasjg/core/cuentas/conciliar'
import { useSaldosCuentas } from '@finanzasjg/core/cuentas/hooks'
import {
  Boton,
  BotonPildora,
  Cargando,
  Encabezado,
  FilaLista,
  Monto,
  Pantalla,
  Seccion,
  Separador,
  Tarjeta,
  TarjetaDestacada,
  Texto,
  Vacio,
} from '../../componentes/ui'
import { MisDeudas } from '../../componentes/MisDeudas'
import { MisFrascos } from '../../componentes/MisFrascos'
import { MisInversiones } from '../../componentes/MisInversiones'
import { Segmentado } from '../../componentes/Segmentado'
import { identidadFondo } from '../../lib/identidad'
import { enMoneda, nombreTipoCuenta } from '../../lib/cuentas'
import { useColores } from '../../lib/tema'

type Vista = 'cuentas' | 'ahorro' | 'inversiones' | 'deudas'

const NUEVO = {
  cuentas: { titulo: 'Cuenta', ruta: '/cuenta/editar' },
  ahorro: { titulo: 'Frasco', ruta: '/frasco/editar' },
  inversiones: { titulo: 'Inversión', ruta: '/inversion/editar' },
  deudas: { titulo: 'Deuda', ruta: '/deuda/editar' },
} as const

/** Mi plata: dónde está (cuentas), para qué se guarda (frascos), lo invertido y lo que se debe. No se suman. */
export default function PantallaMiPlata() {
  const params = useLocalSearchParams<{ seccion?: Vista }>()
  const seccion = params.seccion ?? 'cuentas'
  const nuevo = NUEVO[seccion]

  return (
    <Pantalla>
      <Encabezado
        titulo="Mi plata"
        accion={<BotonPildora titulo={nuevo.titulo} onPress={() => router.push(nuevo.ruta)} />}
      />
      <View style={{ paddingBottom: 14 }}>
        <Segmentado
          etiquetaAccesible="Qué querés ver"
          opciones={[
            { valor: 'cuentas', etiqueta: 'Cuentas' },
            { valor: 'ahorro', etiqueta: 'Ahorro' },
            { valor: 'inversiones', etiqueta: 'Inversiones' },
            { valor: 'deudas', etiqueta: 'Deudas' },
          ]}
          valor={seccion}
          onCambio={(v) => router.setParams({ seccion: v })}
        />
      </View>
      {seccion === 'cuentas' && <MisCuentas />}
      {seccion === 'ahorro' && <MisFrascos />}
      {seccion === 'inversiones' && <MisInversiones />}
      {seccion === 'deudas' && <MisDeudas />}
    </Pantalla>
  )
}

/** F2: cuentas y billeteras con su saldo real. */
function MisCuentas() {
  const c = useColores()
  const oscuro = useColorScheme() === 'dark'
  const { data: cuentas, isLoading, error, refetch, isRefetching } = useSaldosCuentas()
  const totales = totalesPorMoneda(cuentas ?? [])
  const hayDolares = (cuentas ?? []).some((x) => x.moneda === 'USD')

  return (
    <>
      {isLoading ? (
        <Cargando />
      ) : error ? (
        <Texto style={{ color: c.peligro }}>{(error as Error).message}</Texto>
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
        >
          {!cuentas?.length ? (
            <Vacio
              icono="wallet-outline"
              titulo="¿Dónde tenés la plata?"
              detalle="Cargá tu banco, Mercado Pago o el efectivo con su saldo de hoy. Después, cada gasto o ingreso que cargues lo actualiza solo."
              accion="Agregar una cuenta"
              onAccion={() => router.push('/cuenta/editar')}
            />
          ) : (
            <>
              <TarjetaDestacada>
                <View style={{ gap: 4 }}>
                  <Texto variante="chico" style={{ color: c.acentoDestacado, fontWeight: '700' }}>
                    Tenés en pesos
                  </Texto>
                  <Monto
                    texto={formatCurrency(totales.ARS)}
                    tamano={34}
                    color={c.sobreDestacado}
                    colorDecimales={c.sobreDestacadoSuave}
                  />
                  {hayDolares && (
                    <Texto
                      variante="chico"
                      style={{ color: c.sobreDestacadoSuave, fontWeight: '700' }}
                    >
                      y {formatUsd(totales.USD)} en dólares
                    </Texto>
                  )}
                </View>
              </TarjetaDestacada>
              <Boton
                titulo="Transferir entre cuentas"
                variante="suave"
                icono="swap-horizontal"
                onPress={() => router.push('/mover-plata')}
              />
              <Seccion titulo="Mis cuentas" />
              <Tarjeta style={{ paddingVertical: 4, gap: 0 }}>
                {cuentas.map((cta, i) => (
                  <View key={cta.id}>
                    {i > 0 && <Separador />}
                    <FilaLista
                      identidad={identidadFondo(cta.nombre + cta.tipo, oscuro)}
                      iniciales={cta.nombre.slice(0, 2).toUpperCase()}
                      titulo={cta.nombre}
                      detalle={`${nombreTipoCuenta(cta.tipo)}${cta.activa ? '' : ' · inactiva'}`}
                      monto={enMoneda(cta.moneda, cta.saldo)}
                      colorMonto={cta.saldo < 0 ? c.peligro : undefined}
                      apagada={!cta.activa}
                      onPress={() =>
                        router.push({ pathname: '/cuenta/[id]', params: { id: cta.id } })
                      }
                    />
                  </View>
                ))}
              </Tarjeta>
            </>
          )}
        </ScrollView>
      )}
    </>
  )
}
