import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { instalarSupabaseFalso, PERIODO } from './supabaseFalso'

/** Los 4 flujos clave, como los usa una persona. */

let backend

test.beforeEach(async ({ context }) => {
  backend = await instalarSupabaseFalso(context)
})

const escrituras = (ruta) => backend.pedidos.filter((p) => p.ruta === ruta)

test('cargar un gasto con el botón +', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await expect(page.getByRole('heading', { name: 'Fondos del Mes' })).toBeVisible()

  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByLabel('Monto').fill('1500')
  await page.getByLabel('Descripción').fill('Panadería')
  await page.getByLabel('Fondo').selectOption({ label: 'Casa' })
  await page.getByLabel('Categoría').selectOption({ label: 'Super' })
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()

  await expect(page.getByText('Gasto registrado')).toBeVisible()
  const [alta] = escrituras('/rest/v1/movimientos')
  expect(alta.cuerpo[0]).toMatchObject({
    categoria_mensual_id: 'c-super',
    descripcion: 'Panadería',
    monto: 1500,
    medio_pago: 'efectivo',
  })
})

test('cargar un gasto en dólares', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByRole('radio', { name: 'Dólares' }).click()
  await page.getByLabel('Monto en dólares').fill('20')
  // Propone el dolar oficial guardado; se cambia por el de tarjeta.
  await expect(page.getByLabel('Cotización')).toHaveValue('1450')
  await page.getByLabel('Dólar', { exact: true }).selectOption('tarjeta')
  await expect(page.getByText(/Se registran \$\s?37\.700,00/)).toBeVisible()
  await page.getByLabel('Descripción').fill('Libro')
  await page.getByLabel('Fondo').selectOption({ label: 'Casa' })
  await page.getByLabel('Categoría').selectOption({ label: 'Super' })
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()

  await expect(page.getByText('Gasto registrado')).toBeVisible()
  const [alta] = escrituras('/rest/v1/movimientos')
  expect(alta.cuerpo[0]).toMatchObject({
    descripcion: 'Libro',
    monto: 37700,
    moneda: 'USD',
    monto_original: 20,
    cotizacion: 1885,
    tipo_cotizacion: 'tarjeta',
  })
})

test('cargar un gasto desde una cuenta', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByLabel('Monto').fill('800')
  await page.getByLabel('Descripción').fill('Farmacia')
  await page.getByLabel('Fondo').selectOption({ label: 'Casa' })
  await page.getByLabel('Categoría').selectOption({ label: 'Super' })
  // En pesos no se ofrece la cuenta en dolares.
  await expect(page.getByLabel('Cuenta', { exact: true }).locator('option')).toHaveText([
    'Sin cuenta',
    'Banco',
  ])
  await page.getByLabel('Cuenta', { exact: true }).selectOption({ label: 'Banco' })
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()

  await expect(page.getByText('Gasto registrado')).toBeVisible()
  const [alta] = escrituras('/rest/v1/movimientos')
  expect(alta.cuerpo[0]).toMatchObject({ descripcion: 'Farmacia', cuenta_id: 'cta-banco' })
})

test('conciliar una cuenta con el saldo real', async ({ page }) => {
  await page.goto('#/cuentas')
  await expect(page.getByText('$ 250.000,00').first()).toBeVisible()
  await page.getByRole('button', { name: 'Conciliar' }).first().click()
  await page.getByLabel('Saldo real').fill('245000')
  await expect(page.getByText(/Ajuste de −\$\s?5\.000,00/)).toBeVisible()
  await page.getByRole('button', { name: 'Conciliar' }).last().click()

  await expect(page.getByText('Saldo conciliado')).toBeVisible()
  const [ajuste] = escrituras('/rest/v1/movimientos_cuenta')
  expect(ajuste.cuerpo[0]).toMatchObject({
    tipo: 'ajuste',
    desde_cuenta_id: 'cta-banco',
    hacia_cuenta_id: null,
    monto: 5000,
  })
})

test('ponerle una meta a un fondo de ahorro', async ({ page }) => {
  await page.goto(`#/analytics/${PERIODO}`)
  await page.getByRole('button', { name: 'Ponerle meta' }).click()
  await page.getByLabel('Objetivo').fill('500000')
  await page.getByLabel('Para cuándo (opcional)').fill('2027-12')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()

  await expect(page.getByRole('dialog')).toBeHidden()
  const [cambio] = escrituras('/rest/v1/fondos_plantilla')
  expect(cambio.metodo).toBe('PATCH')
  expect(cambio.cuerpo).toMatchObject({
    meta_monto: 500000,
    meta_fecha: '2027-12-01',
    meta_inicial: 0,
  })
})

test('las reglas eligen la categoría y se pueden crear al cargar', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByLabel('Monto').fill('1000')
  await page.getByLabel('Descripción').fill('Renovación Plazo fijo')
  await expect(page.getByLabel('Fondo')).toHaveValue('f-ahorro')
  await expect(page.getByLabel('Categoría')).toHaveValue('c-plazo')
  await expect(page.getByText('Categoría elegida por la regla «plazo».')).toBeVisible()

  // Sin regla: se elige a mano y se pide recordarla.
  await page.getByLabel('Descripción').fill('Carrefour Express')
  await page.getByLabel('Fondo').selectOption({ label: 'Casa' })
  await page.getByLabel('Categoría').selectOption({ label: 'Super' })
  await page.getByLabel('Usar siempre esta categoría para «carrefour express»').check()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()

  await expect(page.getByText('Gasto registrado')).toBeVisible()
  await expect.poll(() => escrituras('/rest/v1/reglas_categoria').length).toBe(1)
  expect(escrituras('/rest/v1/reglas_categoria')[0].cuerpo[0]).toEqual({
    patron: 'carrefour express',
    categoria_plantilla_id: 'cp-super',
  })
})

test('el botón + recuerda el último fondo y categoría', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByLabel('Monto').fill('100')
  await page.getByLabel('Descripción').fill('Café')
  await page.getByLabel('Fondo').selectOption({ label: 'Casa' })
  await page.getByLabel('Categoría').selectOption({ label: 'Super' })
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Gasto registrado')).toBeVisible()

  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await expect(page.getByLabel('Fondo')).toHaveValue('f-casa')
  await expect(page.getByLabel('Categoría')).toHaveValue('c-super')
})

test('transferir entre fondos', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Pasar a un fondo' }).click()
  await page.getByLabel('Desde', { exact: true }).selectOption('f-casa')
  await page.getByLabel('Hacia', { exact: true }).selectOption('f-ahorro')
  await page.getByLabel('Monto', { exact: true }).fill('20000')
  await page.getByRole('button', { name: 'Pasar plata', exact: true }).click()

  await expect.poll(() => escrituras('/rest/v1/rpc/transferir_entre_fondos').length).toBe(1)
  expect(escrituras('/rest/v1/rpc/transferir_entre_fondos')[0].cuerpo).toMatchObject({
    p_periodo_id: 'p-1',
    p_origen_id: 'f-casa',
    p_destino_id: 'f-ahorro',
    p_monto: 20000,
  })
})

test('cubrir un fondo pasado con dinero sin asignar', async ({ page }) => {
  backend.datos.fondos[0].categorias_mensuales[0].movimientos[0].monto = 130000
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Agregar plata a Casa' }).click()

  // Viene elegido lo sin asignar y el monto que falta.
  await expect(page.getByLabel('Desde', { exact: true })).toHaveValue('sin-asignar')
  await expect(page.getByLabel('Hacia', { exact: true })).toHaveValue('f-casa')
  const monto = page.getByLabel('Monto', { exact: true })
  await expect(monto).toHaveValue('30000')

  // No deja usar más de lo que hay.
  await monto.fill('200001')
  await page.getByRole('button', { name: 'Pasar plata', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No alcanza')
  expect(escrituras('/rest/v1/rpc/asignar_a_fondo')).toHaveLength(0)

  await monto.fill('30000')
  await page.getByRole('button', { name: 'Pasar plata', exact: true }).click()
  await expect.poll(() => escrituras('/rest/v1/rpc/asignar_a_fondo').length).toBe(1)
  expect(escrituras('/rest/v1/rpc/asignar_a_fondo')[0].cuerpo).toMatchObject({
    p_periodo_id: 'p-1',
    p_destino_id: 'f-casa',
    p_monto: 30000,
  })
  await expect(
    page
      .getByText('Sin asignar', { exact: true })
      .locator('..')
      .getByText(/170\.000,00/),
  ).toBeVisible()
})

test('cerrar el mes deja todo en solo lectura', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cerrar Mes' }).click()
  await page.getByRole('button', { name: 'Cerrar Período' }).click()

  await expect.poll(() => escrituras('/rest/v1/rpc/cerrar_periodo').length).toBe(1)
  expect(escrituras('/rest/v1/rpc/cerrar_periodo')[0].cuerpo).toEqual({ p_periodo: PERIODO })
  await expect(page.getByRole('button', { name: 'Cargar gasto' })).toBeDisabled()
})

test('registrar una compra en cuotas', async ({ page }) => {
  await page.goto('#/tarjetas')
  await page.getByRole('button', { name: 'Registrar cargo' }).click()
  const form = page.getByRole('dialog').or(page.locator('form')).last()
  await form
    .getByLabel('Tarjeta', { exact: true })
    .selectOption('11111111-1111-4111-8111-111111111111')
  await form.getByLabel('Descripción', { exact: true }).fill('Heladera')
  await form.getByLabel('Monto total ($)', { exact: true }).fill('600000')
  await form.getByLabel('Cantidad de cuotas', { exact: true }).fill('6')
  await form.getByLabel('Fondo', { exact: true }).selectOption({ label: 'Casa' })
  await form.getByLabel('Categoría', { exact: true }).selectOption({ label: 'Electro' })
  await page.getByRole('button', { name: 'Registrar compra en cuotas' }).click()

  await expect.poll(() => escrituras('/rest/v1/rpc/registrar_compra_cuotas').length).toBe(1)
  expect(escrituras('/rest/v1/rpc/registrar_compra_cuotas')[0].cuerpo).toMatchObject({
    p_tarjeta_id: '11111111-1111-4111-8111-111111111111',
    p_descripcion: 'Heladera',
    p_monto_total: 600000,
    p_cantidad_cuotas: 6,
    p_categoria_plantilla_id: '22222222-2222-4222-8222-222222222222',
  })
})

test('pasar una compra en cuotas a dólares', async ({ page }) => {
  await page.goto('#/tarjetas')
  const lista = page.getByRole('list', { name: 'Compras registradas' })
  await lista.getByRole('button', { name: 'Editar Teléfono' }).click()
  await page.getByRole('radio', { name: 'Dólares' }).click()
  await page.getByLabel('Monto total (USD)', { exact: true }).fill('500')
  await expect(page.getByLabel('Cotización', { exact: true })).toHaveValue('1885')
  await expect(page.getByText(/Son \$\s*942\.500,00/)).toBeVisible()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()

  await expect.poll(() => escrituras('/rest/v1/rpc/editar_compra_cuotas').length).toBe(1)
  expect(escrituras('/rest/v1/rpc/editar_compra_cuotas')[0].cuerpo).toMatchObject({
    p_monto_total: 942500,
    p_moneda: 'USD',
    p_monto_original: 500,
    p_cotizacion: 1885,
    p_tipo_cotizacion: 'tarjeta',
  })
  await expect(lista.getByText('USD 500,00 a $ 1.885')).toBeVisible()

  // Al volver a editar aparece el monto en dólares.
  await lista.getByRole('button', { name: 'Editar Teléfono' }).click()
  await expect(page.getByLabel('Monto total (USD)', { exact: true })).toHaveValue('500')
})

test('corregir y borrar una compra en cuotas mal cargada', async ({ page }) => {
  await page.goto('#/tarjetas')
  const lista = page.getByRole('list', { name: 'Compras registradas' })
  await lista.getByRole('button', { name: 'Editar Teléfono' }).click()
  await expect(page.getByLabel('Categoría', { exact: true })).toHaveValue(
    '22222222-2222-4222-8222-222222222222',
  )
  await page.getByLabel('Monto total ($)', { exact: true }).fill('2500000')
  await expect(page.getByText('Al guardar se rehacen las cuotas')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()

  await expect.poll(() => escrituras('/rest/v1/rpc/editar_compra_cuotas').length).toBe(1)
  expect(escrituras('/rest/v1/rpc/editar_compra_cuotas')[0].cuerpo).toMatchObject({
    p_compra_cuota_id: '44444444-4444-4444-8444-444444444444',
    p_monto_total: 2500000,
    p_cantidad_cuotas: 5,
    p_primer_periodo_impacto: PERIODO,
  })
  await expect(lista.getByText(/2\.500\.000,00 en 5 cuotas/)).toBeVisible()

  await lista.getByRole('button', { name: 'Borrar Teléfono' }).click()
  await page.getByRole('button', { name: 'Borrar', exact: true }).click()
  await expect.poll(() => escrituras('/rest/v1/compras_cuotas').length).toBe(1)
  await expect(lista).toHaveCount(0)
})

test('buscar movimientos en todos los meses', async ({ page }) => {
  await page.goto('#/movimientos')
  await expect(page.getByText('Coto')).toBeVisible()
  await page.getByLabel('Buscar por descripción').fill('coto')
  await expect
    .poll(() =>
      backend.consultas.some(
        (u) =>
          u.pathname === '/rest/v1/movimientos' &&
          u.searchParams.get('descripcion') === 'ilike.%coto%',
      ),
    )
    .toBe(true)
})

test('importar un extracto en CSV', async ({ page }) => {
  const [anio, mes] = PERIODO.split('-')
  const csv = [
    'Fecha;Concepto;Importe',
    `03/${mes}/${anio};COTO;-40.000,00`,
    `05/${mes}/${anio};PLAZO FIJO BANCO;-150.000,00`,
    `06/${mes}/${anio};Farmacia;-2.500,50`,
    `07/${mes}/${anio};Transferencia recibida;80.000,00`,
  ].join('\n')

  await page.goto(`#/importar/${PERIODO}`)
  await page.getByLabel('Archivo a importar').setInputFiles({
    name: 'extracto.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv, 'utf-8'),
  })
  await expect(page.getByText('4 movimientos leídos')).toBeVisible()
  // Coto ya está cargado, el ingreso viene destildado y la regla eligió Plazo fijo.
  await expect(page.getByLabel('Importar COTO')).not.toBeChecked()
  await expect(page.getByLabel('Importar Transferencia recibida')).not.toBeChecked()
  await expect(page.getByLabel('Categoría de PLAZO FIJO BANCO')).toHaveValue('c-plazo')
  await page.getByLabel('Categoría de Farmacia').selectOption({ label: 'Super' })
  await page.getByRole('button', { name: 'Importar 2' }).click()

  await expect(page.getByRole('status')).toContainText('se importaron 2 gastos')
  const insert = escrituras('/rest/v1/movimientos').find((p) => Array.isArray(p.cuerpo))
  expect(insert.cuerpo).toMatchObject([
    { descripcion: 'PLAZO FIJO BANCO', monto: 150000, categoria_mensual_id: 'c-plazo' },
    { descripcion: 'Farmacia', monto: 2500.5, categoria_mensual_id: 'c-super' },
  ])
})

test('ver la evolución anual en pesos de hoy', async ({ page }) => {
  await page.goto(`#/analytics/${PERIODO}`)
  await page.getByRole('button', { name: 'Pesos de hoy' }).click()
  await expect(page.getByText('Montos ajustados por inflación')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pesos de hoy' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('el resumen del mes suma lo que quedó del mes anterior y descuenta los fondos', async ({
  page,
}) => {
  await page.goto(`#/mes/${PERIODO}`)
  // 300.000 de ingresos + 50.000 del mes anterior - 150.000 en fondos.
  const tarjeta = (titulo) => page.getByText(titulo, { exact: true }).locator('..')
  await expect(tarjeta('Dinero disponible')).toContainText(/\$\s?350\.000,00/)
  await expect(tarjeta('Dinero disponible')).toContainText(/50\.000,00 que te quedó de/)
  await expect(tarjeta('Repartido en fondos')).toContainText(/\$\s?150\.000,00/)
  await expect(tarjeta('Sin asignar')).toContainText(/\$\s?200\.000,00/)
  await expect(tarjeta('Gastado')).toContainText(/Quedan \$\s?110\.000,00 en los fondos/)
})

test('guardar en un frasco con el botón +, sin pasarse del tope', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByRole('radio', { name: 'Ahorro' }).click()

  // Mas de lo que hay sin asignar: avisa y no registra nada.
  await page.getByLabel('Monto').fill('250000')
  await page.getByRole('button', { name: 'Guardar en el frasco' }).click()
  await expect(page.getByRole('alert')).toContainText('No alcanza')
  expect(escrituras('/rest/v1/rpc/mover_plata_frasco')).toHaveLength(0)

  await page.getByLabel('Monto').fill('30000')
  await page.getByLabel('De dónde sale').selectOption('f-casa')
  await page.getByRole('button', { name: 'Guardar en el frasco' }).click()
  await expect(page.getByText(/Guardaste \$\s?30\.000,00 en Mudanza/)).toBeVisible()
  const [pase] = escrituras('/rest/v1/rpc/mover_plata_frasco')
  expect(pase.cuerpo).toMatchObject({
    p_frasco_id: 'fr-mudanza',
    p_periodo_id: 'p-1',
    p_monto: 30000,
    p_fondo_id: 'f-casa',
  })
  await expect(page.getByText(/− \$\s?30\.000,00 que guardaste o invertiste/)).toBeVisible()
})

test('un frasco que se pasa del tope ofrece guardar lo que falta', async ({ page }) => {
  backend.datos.frascos[0].saldo = 990000
  await page.goto('#/ahorro')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.getByLabel('Monto').fill('25000')
  await page.getByRole('button', { name: 'Guardar en el frasco' }).click()
  await expect(page.getByRole('button', { name: /Subir el tope a \$\s?1\.015\.000/ })).toBeVisible()
  await page.getByRole('button', { name: 'Guardar solo lo que falta' }).click()

  await expect(page.getByText('¡Frasco lleno!')).toBeVisible()
  expect(escrituras('/rest/v1/rpc/mover_plata_frasco')[0].cuerpo.p_monto).toBe(10000)
})

test('sacar plata de un frasco', async ({ page }) => {
  await page.goto('#/ahorro')
  await page.getByRole('button', { name: 'Sacar', exact: true }).click()
  await page.getByLabel('Monto').fill('100000')
  await page.getByLabel('Para qué la sacás (opcional)').fill('Arreglo del auto')
  await page.getByRole('button', { name: 'Sacar del frasco' }).click()

  await expect(page.getByText(/Ya está disponible/)).toBeVisible()
  const [pase] = escrituras('/rest/v1/rpc/mover_plata_frasco')
  expect(pase.cuerpo).toMatchObject({ p_monto: -100000, p_nota: 'Arreglo del auto' })
  expect(pase.cuerpo.p_fondo_id).toBeUndefined()
})

test('crear un frasco con aporte automático', async ({ page }) => {
  await page.goto('#/ahorro')
  await page.getByRole('button', { name: 'Nuevo frasco' }).click()
  await page.getByLabel('Para qué es').fill('Teléfono')
  await page.getByLabel('Moneda').selectOption('USD')
  await page.getByLabel('Tope (USD)').fill('800')
  await page.getByLabel('Cómo se llena').selectOption('automatico')
  await page.getByLabel('Monto por mes (USD)').fill('100')
  await page.getByRole('button', { name: 'Crear frasco' }).click()

  await expect(page.getByRole('heading', { name: 'Teléfono' })).toBeVisible()
  expect(escrituras('/rest/v1/frascos')[0].cuerpo).toMatchObject({
    nombre: 'Teléfono',
    moneda: 'USD',
    tope: 800,
    aporte_automatico: 100,
    saldo_inicial: 0,
  })
})

test('pasar los fondos de ahorro a frascos confirmando los saldos', async ({ page }) => {
  backend.datos.porConvertir = [
    {
      plantilla_id: 'fp-ahorro',
      nombre: 'Ahorro',
      saldo: 60000,
      tope: 500000,
      fecha: null,
      aporte: 20000,
      cargos: [],
    },
  ]
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('link', { name: 'Revisá los saldos y pasá tus fondos de ahorro' }).click()
  await page.getByLabel('Ahorrado hoy').fill('55000')
  await page.getByRole('button', { name: 'Ver cómo queda' }).click()
  await expect(page.getByText(/Así queda/)).toBeVisible()
  await page.getByRole('button', { name: 'Convertir a frascos' }).click()

  await expect(page.getByText('Listo, tus fondos ya son frascos')).toBeVisible()
  const pedidos = escrituras('/rest/v1/rpc/convertir_fondos_ahorro')
  expect(pedidos.map((p) => p.cuerpo.p_simular)).toEqual([true, false])
  expect(pedidos[1].cuerpo.p_fondos).toEqual([
    { plantilla_id: 'fp-ahorro', saldo: 55000, tope: 500000, fecha: null, aporte: 20000 },
  ])
})

test('un aporte pendiente se puede guardar desde el mes', async ({ page }) => {
  backend.datos.aportesPendientes = [
    { frasco_id: 'fr-mudanza', periodo_id: 'p-1', monto: 50000, motivo: 'sin_plata' },
  ]
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Guardar ahora' }).click()
  await expect(page.getByLabel('Monto')).toHaveValue('50000')
  await page.getByRole('button', { name: 'Guardar en el frasco' }).click()
  await expect(page.getByText(/Guardaste \$\s?50\.000,00 en Mudanza/)).toBeVisible()
})

const PRESTAMO = {
  id: 'd-prestamo',
  nombre: 'Préstamo',
  moneda: 'ARS',
  saldo: 80000,
  pagado: 20000,
  archivado_at: null,
}

test('cargar una deuda, pagarla con el botón + y borrar el pago', async ({ page }) => {
  await page.goto('#/deudas')
  // Sin deudas, el + no ofrece pagarlas.
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await expect(page.getByRole('radio', { name: 'Ingreso' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Abonar deuda' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cancelar' }).click()

  await page.getByRole('button', { name: 'Nueva deuda' }).click()
  await page.getByLabel('A quién o qué le debés').fill('Préstamo')
  await page.getByLabel(/Cuánto debés hoy/).fill('80000')
  await page.getByRole('button', { name: 'Cargar deuda' }).click()
  await expect(page.getByText('Deuda cargada')).toBeVisible()
  expect(escrituras('/rest/v1/deudas')[0].cuerpo).toMatchObject({
    nombre: 'Préstamo',
    moneda: 'ARS',
    monto_inicial: 80000,
  })

  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByRole('radio', { name: 'Abonar deuda' }).click()
  await page.getByLabel('Monto').fill('30000')
  await page.getByRole('button', { name: 'Abonar', exact: true }).click()
  await expect(page.getByText(/Abonaste .*30\.000,00 a Préstamo\. Te quedan/)).toBeVisible()
  const [pago] = escrituras('/rest/v1/rpc/pagar_deuda')
  expect(pago.cuerpo).toMatchObject({ p_periodo_id: 'p-1', p_monto: 30000 })
  expect(pago.cuerpo.p_fondo_id).toBeUndefined()

  const tarjeta = page.getByRole('article').filter({ hasText: 'Préstamo' })
  await expect(tarjeta.getByText(/50\.000,00/)).toBeVisible()
  await tarjeta.getByRole('button', { name: 'Movimientos' }).click()
  await tarjeta.getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('button', { name: 'Borrar' }).last().click()
  await expect(tarjeta.getByText(/80\.000,00/)).toBeVisible()
})

test('pagar de más ofrece pagar solo lo que falta', async ({ page }) => {
  backend.datos.deudas.push({ ...PRESTAMO })
  await page.goto('#/deudas')
  await page.getByRole('button', { name: 'Abonar a la deuda' }).click()
  await page.getByLabel('Monto').fill('90000')
  await page.getByRole('button', { name: 'Abonar', exact: true }).click()
  await expect(page.getByText(/Es más de lo que debés/)).toBeVisible()
  expect(escrituras('/rest/v1/rpc/pagar_deuda')).toHaveLength(0)

  await page.getByRole('button', { name: 'Abonar solo lo que falta' }).click()
  await expect(page.getByText('¡Deuda saldada!')).toBeVisible()
  expect(escrituras('/rest/v1/rpc/pagar_deuda')[0].cuerpo.p_monto).toBe(80000)
})

test('pagar en pesos una deuda en dólares desde un fondo', async ({ page }) => {
  backend.datos.deudas.push({ ...PRESTAMO, moneda: 'USD', saldo: 100, pagado: 0 })
  await page.goto('#/deudas')
  await page.getByRole('button', { name: 'Abonar a la deuda' }).click()
  await page.getByLabel('Monto en dólares').fill('50')
  await page.getByLabel('Cotización').fill('1500')
  await expect(page.getByText(/Se descuentan .*75\.000,00/)).toBeVisible()
  // En Casa quedan 60.000: no alcanza y no se registra.
  await page.getByLabel('De dónde sale').selectOption('f-casa')
  await page.getByRole('button', { name: 'Abonar', exact: true }).click()
  await expect(page.getByText(/No alcanza: en Casa hay/)).toBeVisible()
  expect(escrituras('/rest/v1/rpc/pagar_deuda')).toHaveLength(0)

  await page.getByLabel('Monto en dólares').fill('20')
  await page.getByRole('button', { name: 'Abonar', exact: true }).click()
  await expect(page.getByText(/Te quedan .*80,00/)).toBeVisible()
  expect(escrituras('/rest/v1/rpc/pagar_deuda')[0].cuerpo).toMatchObject({
    p_monto: 20,
    p_fondo_id: 'f-casa',
    p_cotizacion: 1500,
    p_tipo_cotizacion: 'manual',
  })
})

test('corregir el saldo de una deuda por intereses', async ({ page }) => {
  backend.datos.deudas.push({ ...PRESTAMO })
  await page.goto('#/deudas')
  await page.getByRole('button', { name: 'Corregir saldo' }).click()
  await page.getByLabel(/Cuánto debés hoy/).fill('95000')
  await page.getByLabel('Motivo (opcional)').fill('Intereses')
  await page.getByRole('button', { name: 'Guardar saldo' }).click()
  await expect(page.getByRole('article').getByText(/95\.000,00/)).toBeVisible()
  expect(escrituras('/rest/v1/rpc/corregir_deuda')[0].cuerpo).toEqual({
    p_deuda_id: 'd-prestamo',
    p_saldo: 95000,
    p_nota: 'Intereses',
  })
})

test('deuda ya no es un tipo de fondo', async ({ page }) => {
  await page.goto('#/configuracion')
  await page.getByRole('button', { name: 'Crear fondo' }).click()
  await expect(page.getByLabel('Nombre del Fondo')).toBeVisible()
  await expect(page.getByLabel('Tipo')).toHaveCount(0)
  await page.getByLabel('Nombre del Fondo').fill('Auto')
  await page.getByRole('button', { name: 'Crear Fondo', exact: true }).last().click()
  await expect(page.getByText('Fondo creado')).toBeVisible()
  expect([escrituras('/rest/v1/fondos_plantilla')[0].cuerpo].flat()[0]).toMatchObject({
    nombre: 'Auto',
    tipo: 'gasto',
  })
})

test('un fondo de deuda no recibe plata y lleva a la sección Deudas', async ({ page }) => {
  backend.datos.fondos.push({
    id: 'f-banco',
    plantilla_id: 'fp-banco',
    nombre: 'Banco',
    tipo: 'deuda',
    monto_presupuestado: 40000,
    periodo_id: 'p-1',
    categorias_mensuales: [],
  })
  backend.datos.deudasPorConvertir = [
    { plantilla_id: 'fp-banco', nombre: 'Banco', sin_gastar: 40000, cargos: [] },
    { plantilla_id: 'fp-primo', nombre: 'Primo', sin_gastar: 10000, cargos: [] },
  ]
  await page.goto(`#/mes/${PERIODO}`)
  await expect(page.getByRole('link', { name: 'Pasar a Deudas' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar plata a Casa' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar plata a Banco' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Agregar plata a Casa' }).click()
  await expect(page.locator('#transferencia-fondo-destino option[value="f-casa"]')).toHaveCount(1)
  await expect(page.locator('#transferencia-fondo-destino option[value="f-banco"]')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.goto('#/deudas')
  await page.getByRole('button', { name: 'Ver cómo queda' }).click()
  await expect(page.getByText(/Poné cuánto debés hoy\. Si ya está paga/)).toBeVisible()
  await page.getByRole('radio', { name: 'Una sola con todo' }).check()
  await page.getByLabel(/Cuánto debés hoy/).fill('300000')
  await page.getByRole('button', { name: 'Ver cómo queda' }).click()
  await expect(page.getByText('Así queda')).toBeVisible()
  await page.getByRole('button', { name: 'Pasar a Deudas' }).click()
  await expect(page.getByText('Listo, tus deudas ya están en su sección')).toBeVisible()
  await expect(page.getByRole('article').getByText(/300\.000,00/)).toBeVisible()
  const pedidos = escrituras('/rest/v1/rpc/convertir_fondos_deuda')
  expect(pedidos.map((p) => p.cuerpo.p_simular)).toEqual([true, false])
  expect(pedidos[1].cuerpo.p_deudas).toEqual([
    { nombre: 'Mis deudas', moneda: 'ARS', monto: 300000, fondos: ['fp-banco', 'fp-primo'] },
  ])
})

test('ajustar el capital muestra la TNA real y descuenta la inflación', async ({ page }) => {
  await page.goto('#/inversiones')
  await page.getByRole('link', { name: /Bonos/ }).click()
  await expect(page.getByText(/TNA estimada \(8 %\), en 10 años/)).toBeVisible()

  await page.getByRole('button', { name: 'Ajustar capital' }).click()
  await page.getByLabel('Cuánto tenés (USD)').fill('2200')
  await page.getByRole('button', { name: 'Guardar ajuste' }).click()

  await expect(page.getByText('En el año rindió 10 %. TNA real: 9,76 %.')).toBeVisible()
  await expect(page.getByText(/TNA real \(9,76 %\), en 10 años/)).toBeVisible()
  expect(escrituras('/rest/v1/rpc/ajustar_inversion')[0].cuerpo).toMatchObject({
    p_inversion_id: 'inv-dolares',
    p_capital: 2200,
  })

  await page.getByRole('radio', { name: '50 años' }).click()
  await expect(page.getByText(/TNA real \(9,76 %\), en 50 años/)).toBeVisible()
  await page.getByLabel('Descontar la inflación').check()
  await expect(page.getByLabel('Inflación por año (%)')).toHaveValue('3')
  await expect(page.getByText(/Descontando la inflación, la diferencia es/)).toBeVisible()
})

test('invertir en dólares con el botón +', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByRole('radio', { name: 'Invertir' }).click()
  await page.getByLabel('Dólar', { exact: true }).selectOption('oficial')

  await page.getByLabel('Monto en dólares').fill('1000')
  await page.getByRole('button', { name: 'Invertir', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No alcanza')
  expect(escrituras('/rest/v1/rpc/mover_plata_inversion')).toHaveLength(0)

  await page.getByLabel('Monto en dólares').fill('100')
  await expect(page.getByText(/Se descuentan \$\s?145\.000,00/)).toBeVisible()
  await page.getByRole('button', { name: 'Invertir', exact: true }).click()
  await expect(page.getByText('Invertiste USD 100,00 en Bonos')).toBeVisible()
  expect(escrituras('/rest/v1/rpc/mover_plata_inversion')[0].cuerpo).toMatchObject({
    p_monto: 100,
    p_cotizacion: 1450,
    p_tipo_cotizacion: 'oficial',
  })
  await expect(page.getByText(/− \$\s?145\.000,00 que guardaste o invertiste/)).toBeVisible()
})

test('simular, comparar dos opciones y crear la inversión', async ({ page }) => {
  await page.goto('#/inversiones')
  await page.getByRole('button', { name: 'Simular' }).click()
  await page.getByLabel('Capital inicial ($)').fill('100000')
  await page.getByLabel('Aporte por mes ($)').fill('10000')
  await page.getByLabel('TNA (%)').fill('30')
  await page.getByRole('radio', { name: '5 años', exact: true }).click()
  await expect(page.getByText('En 5 años tendrías')).toBeVisible()

  await page.getByRole('button', { name: 'Comparar con otra' }).click()
  await page.locator('#b-tna').fill('20')
  await expect(page.getByText('Opción B, en 5 años tendrías')).toBeVisible()
  expect(escrituras('/rest/v1/')).toHaveLength(0)

  await page.getByRole('button', { name: 'Crear esta inversión' }).first().click()
  await page.getByLabel('Nombre').fill('Plazo fijo')
  await expect(page.getByLabel('TNA estimada (%)')).toHaveValue('30')
  await page.getByRole('button', { name: 'Crear inversión' }).click()

  // El capital simulado sale del mes: se elige de donde.
  await expect(page.getByLabel('Monto', { exact: true })).toHaveValue('100000')
  await page.getByRole('button', { name: 'Invertir', exact: true }).click()
  await expect(page.getByText(/Invertiste \$\s?100\.000,00 en Plazo fijo/)).toBeVisible()
  expect(escrituras('/rest/v1/inversiones')[0].cuerpo).toMatchObject({
    nombre: 'Plazo fijo',
    moneda: 'ARS',
    tna_estimada: 30,
    capitalizacion_meses: 6,
    capital_inicial: 0,
    aporte_automatico: 10000,
  })
})

test('un aporte automático a una inversión que quedó pendiente', async ({ page }) => {
  backend.datos.aportesPendientesInversion = [
    { inversion_id: 'inv-dolares', periodo_id: 'p-1', monto: 50, motivo: 'sin_cotizacion' },
  ]
  await page.goto(`#/mes/${PERIODO}`)
  await expect(page.getByText('Faltaba la cotización del dólar.')).toBeVisible()
  await page.getByRole('button', { name: 'Invertir ahora' }).click()
  await expect(page.getByLabel('Monto en dólares')).toHaveValue('50')
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Este mes no' }).click()
  await expect(page.getByText('Faltaba la cotización del dólar.')).toBeHidden()
})

test('pasar los fondos de inversión a la sección nueva', async ({ page }) => {
  backend.datos.inversionesPorConvertir = [
    { plantilla_id: 'fp-acc', nombre: 'Acciones', saldo: 60000, aporte: 20000, cargos: [] },
  ]
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('link', { name: /pasá tus fondos de inversión/ }).click()
  await page.getByRole('button', { name: 'Ver cómo queda' }).click()
  await expect(page.getByRole('alert')).toContainText('Poné la TNA')
  await page.getByLabel('TNA estimada (%)').fill('35')
  await page.getByRole('button', { name: 'Ver cómo queda' }).click()
  await expect(page.getByText(/Así queda/)).toBeVisible()
  await page.getByRole('button', { name: 'Convertir a inversiones' }).click()
  await expect(page.getByText('Listo, tus fondos ya son inversiones')).toBeVisible()
  const pedidos = escrituras('/rest/v1/rpc/convertir_fondos_inversion')
  expect(pedidos.map((p) => p.cuerpo.p_simular)).toEqual([true, false])
  expect(pedidos[1].cuerpo.p_fondos).toEqual([
    { plantilla_id: 'fp-acc', saldo: 60000, tna: 35, capitalizacion: 6, aporte: 20000 },
  ])
})

test('servicios y suscripciones en una sola lista', async ({ page }) => {
  // La direccion anterior sigue funcionando.
  await page.goto('#/suscripciones')
  await expect(page.getByRole('heading', { name: 'Servicios', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/#\/servicios$/)
  await expect(page.getByRole('heading', { name: 'Alquiler' })).toBeVisible()
  await expect(page.getByText('Transferencia desde Banco · día 10')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Netflix' })).toBeVisible()
  await expect(page.getByText('Tarjeta Visa · día 5')).toBeVisible()
  await expect(page.getByText('Total por mes').locator('..')).toContainText(/412\.000,00/)
})

test('crear un servicio que se descuenta de un fondo', async ({ page }) => {
  await page.goto('#/servicios')
  await page.getByRole('button', { name: 'Nuevo servicio' }).click()
  await page.getByLabel('Cómo se paga').selectOption('debito')
  await page.getByLabel('Nombre', { exact: true }).fill('Luz')
  await page.getByRole('button', { name: 'Crear servicio' }).click()
  await expect(page.getByRole('alert')).toContainText('El monto debe ser mayor a 0')

  await page.getByLabel('Monto por mes').fill('35000')
  await page.getByLabel('Día en que se paga').fill('12')
  await page.getByLabel('De qué fondo se descuenta').selectOption({ label: 'Electro' })
  await page.getByRole('button', { name: 'Crear servicio' }).click()

  await expect(page.getByRole('heading', { name: 'Luz' })).toBeVisible()
  expect(escrituras('/rest/v1/rpc/crear_servicio')[0].cuerpo).toEqual({
    p_nombre: 'Luz',
    p_monto: 35000,
    p_moneda: 'ARS',
    p_desde: PERIODO,
    p_dia_cobro: 12,
    p_medio_pago: 'debito',
    p_categoria_plantilla_id: '22222222-2222-4222-8222-222222222222',
  })
})

test('un servicio con tarjeta se crea como suscripción', async ({ page }) => {
  await page.goto('#/servicios')
  await page.getByRole('button', { name: 'Nuevo servicio' }).click()
  await page.getByLabel('Cómo se paga').selectOption('credito')
  await page.getByPlaceholder('Ej: Netflix, Spotify, etc').fill('Spotify')
  await page.locator('#suscripcion-monto').fill('5000')
  await page
    .locator('select', { hasText: 'Selecciona una tarjeta' })
    .selectOption({ label: 'Visa' })
  await page
    .locator('select', { hasText: 'Elegí dónde se cobra' })
    .selectOption({ label: 'Electro (Casa)' })
  await page.getByRole('button', { name: 'Crear suscripción' }).click()

  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()
  expect(escrituras('/rest/v1/suscripciones')).toHaveLength(1)
  expect(escrituras('/rest/v1/rpc/crear_servicio')).toHaveLength(0)
})

test('cambiar el alquiler desde el mes que viene y cancelarlo', async ({ page }) => {
  await page.goto('#/servicios')
  await page.getByRole('button', { name: 'Cambiar monto' }).click()
  await page.getByLabel('Monto por mes').fill('500000')
  await page.getByLabel('Desde qué mes').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Cambiar monto' }).last().click()

  await expect(page.getByText(/Pasa a \$\s?500\.000,00 en/)).toBeVisible()
  const [cambio] = escrituras('/rest/v1/rpc/cambiar_monto_servicio')
  expect(cambio.cuerpo).toMatchObject({ p_servicio_id: 'sv-alquiler', p_monto: 500000 })
  expect(cambio.cuerpo.p_desde > PERIODO).toBe(true)

  await page.getByRole('button', { name: 'Cambiar monto' }).click()
  await expect(page.getByText('+25 %')).toBeVisible()
  await page.getByRole('button', { name: /Cancelar el cambio de/ }).click()
  await expect(page.getByText('+25 %')).toHaveCount(0)
})

test('la línea de servicios del mes no avisa ni se edita', async ({ page }) => {
  backend.datos.fondos.push({
    id: 'f-serv',
    nombre: 'Servicios fijos',
    tipo: 'gasto',
    monto_presupuestado: 400000,
    de_servicios: true,
    periodo_id: 'p-1',
    categorias_mensuales: [
      {
        id: 'c-alq',
        nombre: 'Alquiler',
        monto_presupuestado: 400000,
        movimientos: [
          {
            id: 'm-alq',
            descripcion: 'Alquiler',
            monto: 400000,
            fecha_transaccion: `${PERIODO.slice(0, 8)}10`,
            medio_pago: 'transferencia',
            servicio_id: 'sv-alquiler',
          },
        ],
      },
    ],
  })
  await page.goto(`#/mes/${PERIODO}`)
  await expect(page.getByText('Se descuenta solo cada mes. Lo cambiás en Servicios.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar plata a Servicios fijos' })).toHaveCount(0)
  await expect(page.getByText(/cerca del límite|se pasó/)).toHaveCount(0)

  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await expect(page.getByLabel('Fondo').locator('option', { hasText: 'Servicios' })).toHaveCount(0)
})

test('evolución del salario contra la inflación, los gastos y el dólar', async ({ page }) => {
  await page.goto('#/ingresos')
  await expect(page.getByRole('heading', { name: 'Ingresos y salario' })).toBeVisible()
  // Los gastos suben 10 % por mes y el sueldo 5 %.
  await expect(page.getByRole('heading', { name: /atrás de tus gastos/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Tu salario compra .* menos/ })).toBeVisible()
  // 300.000 a 1.000 pesos por dólar.
  await expect(page.getByText('USD 300,00').first()).toBeVisible()

  // Un salario viejo se guarda aparte, sin crear un ingreso.
  await page.getByLabel('Salario', { exact: true }).fill('150000')
  await page.getByRole('button', { name: 'Agregar' }).click()
  await expect(page.getByRole('button', { name: /Borrar el salario de/ })).toBeVisible()
  expect(escrituras('/rest/v1/salarios_anteriores')[0].cuerpo).toMatchObject({
    monto: 150000,
    moneda: 'ARS',
  })
  expect(escrituras('/rest/v1/ingresos')).toHaveLength(0)
})

test('cargar un ingreso extra en dólares', async ({ page }) => {
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Agregar Ingreso' }).first().click()
  await page.getByRole('radio', { name: 'Dólares' }).click()
  await page.getByLabel('Dólar', { exact: true }).selectOption('oficial')
  await page.getByLabel('Descripción').fill('Freelance')
  await page.getByLabel('Monto en dólares').fill('100')
  await expect(page.getByText(/Suma \$\s?145\.000,00 a la plata del mes/)).toBeVisible()
  await page.getByRole('button', { name: 'Guardar Ingreso' }).click()
  await expect(page.getByText('Ingreso registrado correctamente')).toBeVisible()
  expect(escrituras('/rest/v1/ingresos')[0].cuerpo).toMatchObject([
    {
      descripcion: 'Freelance',
      monto: 145000,
      moneda: 'USD',
      monto_original: 100,
      cotizacion: 1450,
      tipo_cotizacion: 'oficial',
      es_fijo: false,
    },
  ])
})
