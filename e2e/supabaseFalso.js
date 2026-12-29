/**
 * Supabase falso para las pruebas de punta a punta.
 * Intercepta las llamadas del navegador a Supabase, guarda cada pedido para
 * poder revisarlo y devuelve datos de ejemplo. La logica de la base (RPC,
 * triggers) ya la prueban supabase/tests; aca se prueba la app.
 */

export const URL_SUPABASE = 'https://e2e.supabase.co'

function periodoActual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

export const PERIODO = periodoActual()
const MES_ANTERIOR = (() => {
  const [a, m] = PERIODO.split('-').map(Number)
  return m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, '0')}-01`
})()
const MES_MENOS = (n) => {
  const [a, m] = PERIODO.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1 - n, 1)).toISOString().slice(0, 10)
}
const DIA = (n) => `${PERIODO.slice(0, 8)}${String(n).padStart(2, '0')}`

const USUARIO = {
  id: 'u-1',
  email: 'prueba@example.com',
  aud: 'authenticated',
  role: 'authenticated',
}

/** El mismo dia del año pasado. */
function haceUnAnio() {
  const d = new Date()
  const n = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear() - 1}-${n(d.getMonth() + 1)}-${n(d.getDate())}`
}

function datosIniciales() {
  return {
    // Con fondos, como cualquier cuenta que nunca tocó la preferencia.
    usaFondos: true,
    periodo: { id: 'p-1', periodo: PERIODO, estado: 'activo', usuario_id: 'u-1' },
    fondos: [
      {
        id: 'f-casa',
        nombre: 'Casa',
        tipo: 'gasto',
        monto_presupuestado: 100000,
        periodo_id: 'p-1',
        categorias_mensuales: [
          {
            id: 'c-super',
            plantilla_id: 'cp-super',
            nombre: 'Super',
            monto_presupuestado: 100000,
            movimientos: [
              {
                id: 'm-1',
                descripcion: 'Coto',
                monto: 40000,
                fecha_transaccion: DIA(3),
                medio_pago: 'debito',
              },
            ],
          },
        ],
      },
      {
        id: 'f-ahorro',
        nombre: 'Ahorro',
        tipo: 'ahorro',
        monto_presupuestado: 50000,
        periodo_id: 'p-1',
        categorias_mensuales: [
          {
            id: 'c-plazo',
            plantilla_id: 'cp-plazo',
            nombre: 'Plazo fijo',
            monto_presupuestado: 50000,
            movimientos: [],
          },
        ],
      },
    ],
    resumen: {
      periodo_id: 'p-1',
      total_ingresos: 300000,
      total_presupuestado: 150000,
      total_gastado: 40000,
      dinero_sin_asignar: 200000,
      saldo_arrastrado: 50000,
      total_apartado: 0,
      arrastre_desde: MES_ANTERIOR,
    },
    ingresos: [
      {
        id: 'i-1',
        periodo_id: 'p-1',
        descripcion: 'Sueldo',
        monto: 300000,
        fecha: DIA(1),
        es_fijo: true,
      },
    ],
    // Seis meses de sueldo (sube 5 % por mes) y gastos (suben 10 %), sin el actual.
    historia: [6, 5, 4, 3, 2, 1].map((atras, i) => ({
      periodo: MES_MENOS(atras),
      sueldo: Math.round(200000 * 1.05 ** i),
      gastado: Math.round(100000 * 1.1 ** i),
    })),
    salariosAnteriores: [],
    reglas: [
      {
        id: 'r-1',
        patron: 'plazo',
        categoria_plantilla_id: 'cp-plazo',
        categorias_plantilla: { nombre: 'Plazo fijo', fondos_plantilla: { nombre: 'Ahorro' } },
      },
    ],
    analyticsAnual: [
      {
        periodo_id: 'p-1',
        periodo: PERIODO,
        total_gastado: 120000,
        total_ingresos: 300000,
        total_presupuestado: 250000,
        monto_ahorro_inversion: 50000,
        deuda_tc_comprometida: 30000,
      },
      {
        periodo_id: 'p-0',
        periodo: MES_ANTERIOR,
        total_gastado: 100000,
        total_ingresos: 280000,
        total_presupuestado: 240000,
        monto_ahorro_inversion: 40000,
        deuda_tc_comprometida: 20000,
      },
    ],
    servicios: [
      {
        id: 'sv-alquiler',
        nombre: 'Alquiler',
        dia_cobro: 10,
        medio_pago: 'transferencia',
        cuenta_id: 'cta-banco',
        categoria_plantilla_id: null,
        activo: true,
        servicios_montos: [{ desde: MES_ANTERIOR, monto: 400000, moneda: 'ARS' }],
      },
    ],
    suscripciones: [
      {
        id: 'su-netflix',
        nombre: 'Netflix',
        monto: 12000,
        moneda: 'ARS',
        tarjeta_id: '11111111-1111-4111-8111-111111111111',
        categoria_plantilla_id: '22222222-2222-4222-8222-222222222222',
        frecuencia: 'MENSUAL',
        mes_cobro_anual: null,
        dia_vencimiento: 5,
        activa: true,
      },
    ],
    frascos: [
      {
        id: 'fr-mudanza',
        nombre: 'Mudanza',
        moneda: 'ARS',
        tope: 1000000,
        fecha_objetivo: null,
        saldo: 400000,
        aporte_automatico: 50000,
        archivado_at: null,
        movimientos: 1,
      },
    ],
    movimientosFrasco: [
      {
        id: 'pa-1',
        frasco_id: 'fr-mudanza',
        fecha: DIA(1),
        monto: 50000,
        monto_original: null,
        origen: 'automatico',
        nota: null,
        fondos_mensuales: null,
        periodos_mes: { estado: 'activo' },
      },
    ],
    // Por defecto no hay deudas: cada prueba agrega las suyas.
    deudas: [],
    deudasPorConvertir: [],
    pagosDeuda: [],
    correccionesDeuda: [],
    aportesPendientes: [],
    inversiones: [
      {
        id: 'inv-dolares',
        nombre: 'Bonos',
        moneda: 'USD',
        tna_estimada: 8,
        capitalizacion_meses: 6,
        capital_inicial: 2000,
        fecha_inicio: haceUnAnio(),
        aporte_automatico: null,
        archivado_at: null,
        capital: 2000,
        movimientos: 0,
        fecha_ajuste: null,
      },
    ],
    movimientosInversion: [],
    ajustesInversion: [],
    aportesPendientesInversion: [],
    inversionesPorConvertir: [],
    porConvertir: [],
    metas: [
      {
        plantilla_id: 'fp-ahorro',
        nombre: 'Ahorro',
        tipo: 'ahorro',
        monto_sugerido: 20000,
        meta_monto: null,
        meta_fecha: null,
        meta_inicial: 0,
        acumulado: 60000,
        meses: 3,
      },
    ],
    cuentas: [
      {
        cuenta_id: 'cta-banco',
        nombre: 'Banco',
        tipo: 'banco',
        moneda: 'ARS',
        activa: true,
        saldo_inicial: 100000,
        fecha_saldo_inicial: '2026-01-01',
        saldo: 250000,
      },
      {
        cuenta_id: 'cta-usd',
        nombre: 'Dólares',
        tipo: 'efectivo',
        moneda: 'USD',
        activa: true,
        saldo_inicial: 300,
        fecha_saldo_inicial: '2026-01-01',
        saldo: 300,
      },
    ],
    cotizaciones: [
      { tipo: 'oficial', valor: 1450, actualizado_en: new Date().toISOString() },
      { tipo: 'tarjeta', valor: 1885, actualizado_en: new Date().toISOString() },
    ],
    compras: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        tarjeta_id: '11111111-1111-4111-8111-111111111111',
        descripcion: 'Teléfono',
        monto_total: 25000000,
        cantidad_cuotas: 5,
        fecha_compra: DIA(1),
        primer_periodo_impacto: PERIODO,
        categoria_plantilla_id: '22222222-2222-4222-8222-222222222222',
        es_monto_variable: false,
        saldo_recalculado: null,
        recalculo_desde_cuota: null,
      },
    ],
    tarjetas: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        nombre: 'Visa',
        limite_total: 1000000,
        dia_cierre: 25,
        dia_vencimiento: 5,
        mes_impacto_offset: 1,
        activa: true,
      },
    ],
    plantilla: [
      {
        id: 'fp-casa',
        nombre: 'Casa',
        tipo: 'gasto',
        monto_sugerido: 100000,
        activo: true,
        categorias_plantilla: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            nombre: 'Electro',
            monto_sugerido: 0,
            activo: true,
          },
        ],
      },
    ],
  }
}

/**
 * Instala el Supabase falso en un contexto de Playwright.
 * Devuelve `pedidos`, la lista de escrituras (POST/PATCH/DELETE y RPC).
 */
export async function instalarSupabaseFalso(context) {
  const datos = datosIniciales()
  const pedidos = []
  const consultas = []

  await context.addInitScript((usuario) => {
    const ahora = Math.floor(Date.now() / 1000)
    localStorage.setItem(
      'sb-e2e-auth-token',
      JSON.stringify({
        access_token: 'token-falso',
        refresh_token: 'refresh-falso',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: ahora + 3600,
        user: usuario,
      }),
    )
  }, USUARIO)

  // Cotizaciones del dolar: nunca se sale a internet en las pruebas.
  await context.route('https://dolarapi.com/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cabeceras(),
      body: JSON.stringify([{ casa: 'oficial', venta: 1450 }]),
    }),
  )

  // Inflación del INDEC (A3): 10 % en el mes actual.
  await context.route('https://api.argentinadatos.com/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cabeceras(),
      body: JSON.stringify([{ fecha: `${PERIODO.slice(0, 8)}28`, valor: 10 }]),
    }),
  )
  // Dólar por día: 1.000 en todos los meses de la historia.
  await context.route('https://api.argentinadatos.com/v1/cotizaciones/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cabeceras(),
      body: JSON.stringify(
        datos.historia.map((h) => ({
          casa: 'bolsa',
          venta: 1000,
          fecha: `${h.periodo.slice(0, 8)}10`,
        })),
      ),
    }),
  )

  // Inflación de Estados Unidos: 3 % por año.
  await context.route('https://raw.githubusercontent.com/datasets/cpi-us/**', (route) =>
    route.fulfill({
      status: 200,
      headers: { ...cabeceras(), 'content-type': 'text/plain' },
      body: `Date,Index,Inflation\n2025-01-01,100,\n2026-01-01,103,\n`,
    }),
  )

  await context.route(`${URL_SUPABASE}/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const ruta = url.pathname
    const metodo = req.method()
    const unObjeto = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
    let cuerpo = []
    let estado = 200

    if (metodo === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cabeceras() })
    }

    if (metodo === 'GET') consultas.push(url)
    if (metodo !== 'GET' && metodo !== 'HEAD') {
      pedidos.push({ metodo, ruta, cuerpo: req.postDataJSON?.() ?? null })
    }

    if (ruta === '/auth/v1/user') cuerpo = USUARIO
    else if (ruta === '/rest/v1/periodos_mes') cuerpo = [datos.periodo]
    else if (ruta === '/rest/v1/fondos_mensuales') cuerpo = datos.fondos
    else if (ruta === '/rest/v1/v_resumen_periodo' && !url.searchParams.has('periodo_id')) {
      cuerpo = [
        ...datos.historia.map((h) => ({ periodo: h.periodo, total_gastado: h.gastado })),
        { periodo: PERIODO, total_gastado: datos.resumen.total_gastado },
      ]
    } else if (ruta === '/rest/v1/salarios_anteriores') {
      if (metodo === 'POST') {
        datos.salariosAnteriores.push(req.postDataJSON())
        cuerpo = null
        estado = 201
      } else cuerpo = datos.salariosAnteriores
    } else if (
      ruta === '/rest/v1/ingresos' &&
      url.searchParams.get('select')?.includes('periodos_mes')
    ) {
      cuerpo = [
        ...datos.historia.map((h) => ({
          id: `h-${h.periodo}`,
          monto: h.sueldo,
          moneda: 'ARS',
          monto_original: null,
          es_fijo: true,
          periodos_mes: { periodo: h.periodo },
        })),
        ...datos.ingresos.map((i) => ({
          moneda: 'ARS',
          monto_original: null,
          ...i,
          periodos_mes: { periodo: PERIODO },
        })),
      ]
    } else if (ruta === '/rest/v1/v_resumen_periodo') {
      cuerpo = [{ ...datos.resumen, total_gastado: gastado(datos.fondos) }]
    } else if (ruta === '/rest/v1/preferencias_usuario' && metodo === 'GET') {
      cuerpo = [{ usa_fondos: datos.usaFondos }]
    } else if (ruta === '/rest/v1/preferencias_usuario') {
      datos.usaFondos = [req.postDataJSON()].flat()[0].usa_fondos
      cuerpo = null
      estado = 201
    } else if (ruta === '/rest/v1/v_plata_sin_fondos') {
      const r = datos.resumen
      const enFondos = datos.fondos
        .filter((f) => ['ahorro', 'inversion'].includes(f.tipo) && !f.convertido)
        .reduce((s, f) => s + f.monto_presupuestado - gastado([f]), 0)
      cuerpo = datos.usaFondos
        ? []
        : [
            {
              periodo_id: 'p-1',
              guardado_en_fondos: enFondos,
              libre:
                r.total_ingresos +
                r.saldo_arrastrado -
                r.total_apartado -
                gastado(datos.fondos) -
                enFondos,
            },
          ]
    } else if (ruta === '/rest/v1/rpc/crear_tag') {
      const { p_nombre, p_periodo_id } = req.postDataJSON()
      const id = `cp-${pedidos.length}`
      agregarCategoria(datos.plantilla, 'fp-gastos', 'categorias_plantilla', {
        id,
        nombre: p_nombre,
        activo: true,
      })
      if (p_periodo_id)
        agregarCategoria(datos.fondos, 'f-gastos', 'categorias_mensuales', {
          id: `c-${id}`,
          plantilla_id: id,
          nombre: p_nombre,
          movimientos: [],
        })
      cuerpo = {
        nombre: p_nombre,
        categoria_plantilla_id: id,
        fondo_mensual_id: p_periodo_id ? 'f-gastos' : null,
        categoria_mensual_id: p_periodo_id ? `c-${id}` : null,
      }
    } else if (ruta === '/rest/v1/tarjetas_credito') cuerpo = datos.tarjetas
    else if (ruta === '/rest/v1/compras_cuotas' && metodo === 'DELETE') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      datos.compras = datos.compras.filter((c) => c.id !== id)
      estado = 204
    } else if (ruta === '/rest/v1/compras_cuotas') cuerpo = datos.compras
    else if (ruta === '/rest/v1/v_estado_compra_cuotas') {
      cuerpo = datos.compras.map((c) => ({
        compra_cuota_id: c.id,
        tarjeta_id: c.tarjeta_id,
        descripcion: c.descripcion,
        monto_pactado_original: c.monto_total,
        total_pagado_acumulado: 0,
        saldo_pendiente: c.monto_total,
        cuotas_totales: c.cantidad_cuotas,
        cuotas_pagadas: 0,
        cuotas_pendientes: c.cantidad_cuotas,
      }))
    } else if (ruta === '/rest/v1/v_cuotas_detalle') {
      const [anio, mes] = PERIODO.split('-').map(Number)
      cuerpo = datos.compras.flatMap((c) =>
        Array.from({ length: c.cantidad_cuotas }, (_, i) => ({
          numero_cuota: i + 1,
          periodo: new Date(Date.UTC(anio, mes - 1 + i, 1)).toISOString().slice(0, 10),
          monto: c.monto_total / c.cantidad_cuotas,
          pagada: false,
        })),
      )
    } else if (ruta === '/rest/v1/rpc/editar_compra_cuotas') {
      const p = req.postDataJSON()
      datos.compras = datos.compras.map((c) =>
        c.id === p.p_compra_cuota_id
          ? {
              ...c,
              descripcion: p.p_descripcion,
              monto_total: p.p_monto_total,
              cantidad_cuotas: p.p_cantidad_cuotas,
              moneda: p.p_moneda ?? 'ARS',
              monto_original: p.p_monto_original ?? null,
              cotizacion: p.p_cotizacion ?? null,
              tipo_cotizacion: p.p_tipo_cotizacion ?? null,
            }
          : c,
      )
      cuerpo = null
    } else if (ruta === '/rest/v1/cotizaciones_usuario') cuerpo = datos.cotizaciones
    else if (ruta === '/rest/v1/v_saldos_cuentas') cuerpo = datos.cuentas
    else if (ruta === '/rest/v1/v_metas_ahorro') cuerpo = datos.metas
    else if (ruta === '/rest/v1/v_analytics_anual') cuerpo = datos.analyticsAnual
    else if (ruta === '/rest/v1/reglas_categoria' && metodo === 'GET') cuerpo = datos.reglas
    else if (ruta === '/rest/v1/reglas_categoria') {
      cuerpo = null
      estado = metodo === 'POST' ? 201 : 204
    } else if (ruta === '/rest/v1/movimientos_cuenta' && metodo === 'POST') {
      cuerpo = null
      estado = 201
    } else if (ruta === '/rest/v1/fondos_plantilla') cuerpo = datos.plantilla
    else if (ruta === '/rest/v1/movimientos' && metodo === 'POST') {
      const filas = [req.postDataJSON()].flat()
      cuerpo = filas.map((fila, i) => {
        const nuevo = { id: `m-${pedidos.length + 10}-${i}`, ...fila }
        const cat = datos.fondos
          .flatMap((f) => f.categorias_mensuales)
          .find((c) => c.id === nuevo.categoria_mensual_id)
        cat?.movimientos.push(nuevo)
        return nuevo
      })
      estado = 201
    } else if (ruta === '/rest/v1/movimientos' && (metodo === 'PATCH' || metodo === 'DELETE')) {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      for (const c of datos.fondos.flatMap((f) => f.categorias_mensuales)) {
        const i = c.movimientos.findIndex((m) => m.id === id)
        if (i === -1) continue
        if (metodo === 'DELETE') c.movimientos.splice(i, 1)
        else c.movimientos[i] = { ...c.movimientos[i], ...req.postDataJSON() }
        cuerpo = metodo === 'DELETE' ? null : [c.movimientos[i]]
      }
      if (metodo === 'DELETE') estado = 204
    } else if (ruta === '/rest/v1/ingresos') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      if (metodo === 'POST') {
        cuerpo = [req.postDataJSON()]
          .flat()
          .map((fila, i) => ({ id: `i-${pedidos.length + 10}-${i}`, ...fila }))
        datos.ingresos.push(...cuerpo)
        estado = 201
      } else if (metodo === 'PATCH') {
        const i = datos.ingresos.findIndex((x) => x.id === id)
        datos.ingresos[i] = { ...datos.ingresos[i], ...req.postDataJSON() }
        cuerpo = [datos.ingresos[i]]
      } else if (metodo === 'DELETE') {
        datos.ingresos = datos.ingresos.filter((x) => x.id !== id)
        cuerpo = null
        estado = 204
      } else cuerpo = datos.ingresos
    } else if (ruta === '/rest/v1/rpc/reabrir_periodo') {
      datos.periodo = { ...datos.periodo, estado: 'activo' }
      cuerpo = null
    } else if (ruta === '/rest/v1/movimientos') {
      cuerpo = datos.fondos.flatMap((f) =>
        f.categorias_mensuales.flatMap((c) =>
          c.movimientos.map((m) => ({
            ...m,
            numero_cuota: null,
            total_cuotas: null,
            categorias_mensuales: {
              nombre: c.nombre,
              fondos_mensuales: { nombre: f.nombre, periodos_mes: { periodo: PERIODO } },
            },
          })),
        ),
      )
    } else if (ruta === '/rest/v1/rpc/cerrar_periodo') {
      datos.periodo = { ...datos.periodo, estado: 'cerrado' }
      cuerpo = null
    } else if (ruta === '/rest/v1/rpc/asignar_a_fondo') {
      const { p_destino_id, p_monto } = req.postDataJSON()
      datos.fondos.find((f) => f.id === p_destino_id).monto_presupuestado += p_monto
      datos.resumen.total_presupuestado += p_monto
      datos.resumen.dinero_sin_asignar -= p_monto
      cuerpo = 't-2'
    } else if (ruta === '/rest/v1/servicios_fijos' && metodo === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      Object.assign(
        datos.servicios.find((s) => s.id === id),
        req.postDataJSON(),
      )
      estado = 204
    } else if (ruta === '/rest/v1/servicios_fijos') cuerpo = datos.servicios
    else if (ruta === '/rest/v1/rpc/crear_servicio') {
      const p = req.postDataJSON()
      datos.servicios.push({
        id: `sv-${pedidos.length}`,
        nombre: p.p_nombre,
        dia_cobro: p.p_dia_cobro,
        medio_pago: p.p_medio_pago,
        cuenta_id: p.p_cuenta_id ?? null,
        categoria_plantilla_id: p.p_categoria_plantilla_id ?? null,
        activo: true,
        servicios_montos: [{ desde: p.p_desde, monto: p.p_monto, moneda: p.p_moneda }],
      })
      cuerpo = 'sv-nuevo'
    } else if (ruta === '/rest/v1/rpc/cambiar_monto_servicio') {
      const p = req.postDataJSON()
      const s = datos.servicios.find((x) => x.id === p.p_servicio_id)
      s.servicios_montos = s.servicios_montos
        .filter((m) => m.desde !== p.p_desde)
        .concat({ desde: p.p_desde, monto: p.p_monto, moneda: p.p_moneda })
      cuerpo = null
    } else if (ruta === '/rest/v1/rpc/cancelar_cambio_servicio') {
      const p = req.postDataJSON()
      const s = datos.servicios.find((x) => x.id === p.p_servicio_id)
      s.servicios_montos = s.servicios_montos.filter((m) => m.desde !== p.p_desde)
      cuerpo = null
    } else if (ruta === '/rest/v1/rpc/eliminar_servicio') {
      const { p_servicio_id } = req.postDataJSON()
      datos.servicios = datos.servicios.filter((s) => s.id !== p_servicio_id)
      cuerpo = null
    } else if (ruta === '/rest/v1/suscripciones' && metodo === 'GET') cuerpo = datos.suscripciones
    else if (ruta === '/rest/v1/suscripciones' && metodo === 'POST') {
      const [nueva] = [req.postDataJSON()].flat()
      cuerpo = [{ id: `su-${pedidos.length}`, activa: true, ...nueva }]
      datos.suscripciones.push(cuerpo[0])
      estado = 201
    } else if (ruta === '/rest/v1/v_frascos') cuerpo = datos.frascos
    else if (ruta === '/rest/v1/frascos' && metodo === 'POST') {
      const [nuevo] = [req.postDataJSON()].flat()
      datos.frascos.push({
        id: `fr-${pedidos.length}`,
        archivado_at: null,
        movimientos: 0,
        saldo: nuevo.saldo_inicial,
        ...nuevo,
      })
      cuerpo = null
      estado = 201
    } else if (ruta === '/rest/v1/frascos' && metodo === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      Object.assign(
        datos.frascos.find((f) => f.id === id),
        req.postDataJSON(),
      )
      estado = 204
    } else if (ruta === '/rest/v1/plata_apartada') {
      cuerpo = url.searchParams.has('deuda_id')
        ? datos.pagosDeuda
        : url.searchParams.has('inversion_id')
          ? datos.movimientosInversion
          : datos.movimientosFrasco
    } else if (ruta === '/rest/v1/v_deudas') cuerpo = datos.deudas
    else if (ruta === '/rest/v1/correcciones_deuda') cuerpo = datos.correccionesDeuda
    else if (ruta === '/rest/v1/deudas' && metodo === 'POST') {
      const [nueva] = [req.postDataJSON()].flat()
      datos.deudas.push({
        id: `d-${pedidos.length}`,
        archivado_at: null,
        saldo: nueva.monto_inicial,
        pagado: 0,
        ...nueva,
      })
      cuerpo = null
      estado = 201
    } else if (ruta === '/rest/v1/rpc/pagar_deuda') {
      const p = req.postDataJSON()
      const deuda = datos.deudas.find((d) => d.id === p.p_deuda_id)
      const pesos = p.p_monto * (p.p_cotizacion ?? 1)
      deuda.saldo -= p.p_monto
      deuda.pagado += p.p_monto
      const fondo = datos.fondos.find((f) => f.id === p.p_fondo_id)
      if (fondo) {
        fondo.monto_presupuestado -= pesos
        datos.resumen.total_presupuestado -= pesos
      } else datos.resumen.dinero_sin_asignar -= pesos
      datos.resumen.total_apartado += pesos
      datos.pagosDeuda.push({
        id: `pd-${pedidos.length}`,
        deuda_id: deuda.id,
        fecha: DIA(5),
        created_at: new Date().toISOString(),
        monto: pesos,
        moneda: deuda.moneda,
        monto_original: deuda.moneda === 'USD' ? p.p_monto : null,
        nota: p.p_nota ?? null,
        fondos_mensuales: fondo ? { nombre: fondo.nombre } : null,
        periodos_mes: { estado: 'activo' },
      })
      cuerpo = 'pd'
    } else if (ruta === '/rest/v1/rpc/borrar_pago_deuda') {
      const pago = datos.pagosDeuda.find((p) => p.id === req.postDataJSON().p_id)
      const deuda = datos.deudas.find((d) => d.id === pago.deuda_id)
      deuda.saldo += pago.monto_original ?? pago.monto
      deuda.pagado -= pago.monto_original ?? pago.monto
      datos.resumen.dinero_sin_asignar += pago.monto
      datos.resumen.total_apartado -= pago.monto
      datos.pagosDeuda = datos.pagosDeuda.filter((p) => p !== pago)
      cuerpo = null
    } else if (ruta === '/rest/v1/rpc/corregir_deuda') {
      const p = req.postDataJSON()
      datos.deudas.find((d) => d.id === p.p_deuda_id).saldo = p.p_saldo
      cuerpo = null
    } else if (ruta === '/rest/v1/ajustes_inversion') cuerpo = datos.ajustesInversion
    else if (ruta === '/rest/v1/v_inversiones') cuerpo = datos.inversiones
    else if (ruta === '/rest/v1/inversiones' && metodo === 'POST') {
      const [nueva] = [req.postDataJSON()].flat()
      const fila = {
        id: `inv-${pedidos.length}`,
        archivado_at: null,
        movimientos: 0,
        capital: nueva.capital_inicial,
        fecha_ajuste: null,
        ...nueva,
      }
      datos.inversiones.push(fila)
      cuerpo = [{ id: fila.id }]
      estado = 201
    } else if (ruta === '/rest/v1/aportes_pendientes_inversion' && metodo === 'DELETE') {
      datos.aportesPendientesInversion = []
      estado = 204
    } else if (ruta === '/rest/v1/aportes_pendientes_inversion') {
      cuerpo = datos.aportesPendientesInversion
    } else if (ruta === '/rest/v1/rpc/mover_plata_inversion') {
      const p = req.postDataJSON()
      const inversion = datos.inversiones.find((i) => i.id === p.p_inversion_id)
      const pesos = p.p_monto * (p.p_cotizacion ?? 1)
      inversion.capital += p.p_monto
      inversion.movimientos += 1
      datos.movimientosInversion.unshift({
        id: `mi-${pedidos.length}`,
        inversion_id: inversion.id,
        fecha: p.p_fecha,
        created_at: new Date().toISOString(),
        monto: pesos,
        monto_original: p.p_cotizacion ? p.p_monto : null,
        origen: 'manual',
        nota: p.p_nota ?? null,
        fondos_mensuales: null,
        periodos_mes: { estado: 'activo' },
      })
      datos.resumen.total_apartado += pesos
      datos.resumen.dinero_sin_asignar -= pesos
      cuerpo = 'mi-1'
    } else if (ruta === '/rest/v1/rpc/ajustar_inversion') {
      const p = req.postDataJSON()
      const inversion = datos.inversiones.find((i) => i.id === p.p_inversion_id)
      inversion.capital = p.p_capital
      inversion.fecha_ajuste = p.p_fecha
      datos.ajustesInversion.unshift({
        id: `aj-${pedidos.length}`,
        inversion_id: inversion.id,
        capital: p.p_capital,
        fecha: p.p_fecha,
        nota: p.p_nota ?? null,
        created_at: new Date().toISOString(),
      })
      cuerpo = 'aj-1'
    } else if (ruta === '/rest/v1/rpc/fondos_deuda_por_convertir') {
      cuerpo = datos.deudasPorConvertir
    } else if (ruta === '/rest/v1/rpc/convertir_fondos_deuda') {
      const { p_deudas, p_simular } = req.postDataJSON()
      const vuelve = datos.deudasPorConvertir.reduce((t, f) => t + f.sin_gastar, 0)
      cuerpo = {
        periodo: PERIODO,
        sin_asignar_antes: datos.resumen.dinero_sin_asignar,
        sin_asignar_despues: datos.resumen.dinero_sin_asignar + vuelve,
      }
      if (!p_simular) {
        datos.resumen.dinero_sin_asignar += vuelve
        datos.deudasPorConvertir = []
        for (const d of p_deudas)
          if (d.monto > 0)
            datos.deudas.push({
              id: `d-${datos.deudas.length}`,
              nombre: d.nombre,
              moneda: d.moneda,
              saldo: d.monto,
              pagado: 0,
              archivado_at: null,
            })
      }
    } else if (ruta === '/rest/v1/rpc/fondos_inversion_por_convertir') {
      cuerpo = datos.inversionesPorConvertir
    } else if (ruta === '/rest/v1/rpc/convertir_fondos_inversion') {
      const { p_fondos, p_simular } = req.postDataJSON()
      cuerpo = {
        periodo: PERIODO,
        disponible_antes: 350000,
        disponible_despues: 300000,
        sin_asignar_antes: 200000,
        sin_asignar_despues: 200000,
        fondos: p_fondos.map((f) => ({
          plantilla_id: f.plantilla_id,
          nombre: 'Acciones',
          saldo: f.saldo,
          descontado: 50000,
        })),
      }
      if (!p_simular) datos.inversionesPorConvertir = []
    } else if (ruta === '/rest/v1/aportes_pendientes' && metodo === 'DELETE') {
      datos.aportesPendientes = []
      estado = 204
    } else if (ruta === '/rest/v1/aportes_pendientes') cuerpo = datos.aportesPendientes
    else if (ruta === '/rest/v1/rpc/mover_plata_frasco') {
      const { p_frasco_id, p_monto, p_fondo_id } = req.postDataJSON()
      datos.frascos.find((f) => f.id === p_frasco_id).saldo += p_monto
      datos.resumen.total_apartado += p_monto
      const fondo = datos.fondos.find((f) => f.id === p_fondo_id)
      if (fondo) fondo.monto_presupuestado -= p_monto
      else datos.resumen.dinero_sin_asignar -= p_monto
      cuerpo = 'pa-2'
    } else if (ruta === '/rest/v1/rpc/fondos_por_convertir') cuerpo = datos.porConvertir
    else if (ruta === '/rest/v1/rpc/convertir_fondos_ahorro') {
      const { p_fondos, p_simular } = req.postDataJSON()
      cuerpo = {
        periodo: PERIODO,
        disponible_antes: 350000,
        disponible_despues: 300000,
        sin_asignar_antes: 200000,
        sin_asignar_despues: 200000,
        fondos: p_fondos.map((f) => ({
          plantilla_id: f.plantilla_id,
          nombre: 'Ahorro',
          saldo: f.saldo,
          descontado: 50000,
        })),
      }
      if (!p_simular) datos.porConvertir = []
    } else if (ruta === '/rest/v1/rpc/transferir_entre_fondos') {
      const { p_origen_id, p_destino_id, p_monto } = req.postDataJSON()
      for (const f of datos.fondos) {
        if (f.id === p_origen_id) f.monto_presupuestado -= p_monto
        if (f.id === p_destino_id) f.monto_presupuestado += p_monto
      }
      cuerpo = 't-1'
    } else if (ruta === '/rest/v1/rpc/registrar_compra_cuotas') {
      cuerpo = '33333333-3333-4333-8333-333333333333'
    }

    if (unObjeto && Array.isArray(cuerpo)) {
      if (cuerpo.length === 0) {
        // maybeSingle sin filas: PostgREST responde 406, supabase-js lo traduce a null.
        return route.fulfill({
          status: 406,
          headers: cabeceras(),
          body: JSON.stringify({ code: 'PGRST116', message: 'no rows', details: null, hint: null }),
        })
      }
      cuerpo = cuerpo[0]
    }

    if (estado === 204) return route.fulfill({ status: 204, headers: cabeceras() })
    await route.fulfill({
      status: estado,
      headers: {
        ...cabeceras(),
        'content-range': `0-${Array.isArray(cuerpo) ? Math.max(cuerpo.length - 1, 0) : 0}/${Array.isArray(cuerpo) ? cuerpo.length : 1}`,
      },
      body: JSON.stringify(cuerpo),
    })
  })

  return { pedidos, consultas, datos }
}

/** Lo gastado en una lista de fondos del mes. */
function gastado(fondos) {
  return fondos
    .flatMap((f) => f.categorias_mensuales)
    .flatMap((c) => c.movimientos)
    .reduce((s, m) => s + Number(m.monto), 0)
}

/** crear_tag guarda los tags en un fondo propio, que aparece con el primero. */
function agregarCategoria(fondos, id, lista, categoria) {
  let fondo = fondos.find((f) => f.id === id)
  if (!fondo) {
    fondo = { id, nombre: 'Gastos', tipo: 'gasto', activo: true, monto_presupuestado: 0 }
    fondo[lista] = []
    fondos.push(fondo)
  }
  fondo[lista].push(categoria)
}

function cabeceras() {
  return {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
    'access-control-expose-headers': 'content-range',
  }
}
