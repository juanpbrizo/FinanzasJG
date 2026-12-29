import { expect, test } from '@playwright/test'
import { instalarSupabaseFalso, PERIODO } from './supabaseFalso'

/** Usar la app sin fondos: un total de plata, tags y lo que se guarda. */

let backend

test.beforeEach(async ({ context }) => {
  backend = await instalarSupabaseFalso(context)
})

const escrituras = (ruta) => backend.pedidos.filter((p) => p.ruta === ruta)

test('pasar a usar la app sin fondos y volver', async ({ page }) => {
  await page.goto('#/configuracion')
  await expect(page.getByRole('radio', { name: 'Con fondos' })).toBeChecked()
  await page.getByRole('radio', { name: 'Sin fondos' }).click()
  await expect(page.getByText('Ahora usás la app sin fondos')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tags' })).toBeVisible()
  await expect(page.getByText('Electro')).toBeVisible()

  await page.goto(`#/mes/${PERIODO}`)
  // 300.000 + 50.000 del mes pasado - 40.000 gastados - 50.000 que siguen en el fondo de ahorro.
  await expect(page.getByText('Plata disponible')).toBeVisible()
  await expect(page.getByText(/\$\s?260\.000,00/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fondos del Mes' })).toBeHidden()

  await page.goto('#/configuracion')
  await page.getByRole('radio', { name: 'Con fondos' }).click()
  await expect(page.getByRole('heading', { name: 'Fondos de Presupuesto' })).toBeVisible()
  expect(escrituras('/rest/v1/preferencias_usuario').map((p) => p.cuerpo.usa_fondos)).toEqual([
    false,
    true,
  ])
  await page.goto(`#/mes/${PERIODO}`)
  await expect(page.getByRole('heading', { name: 'Fondos del Mes' })).toBeVisible()
})

test.describe('sin fondos', () => {
  test.beforeEach(() => {
    backend.datos.usaFondos = false
  })

  test('cargar un gasto creando su tag, y verlo en el gráfico', async ({ page }) => {
    await page.goto(`#/mes/${PERIODO}`)
    await page.getByRole('button', { name: 'Cargar gasto' }).click()
    await page.getByLabel('Monto').fill('10000')
    await page.getByLabel('Descripción').fill('Ibuprofeno')
    await expect(page.getByLabel('Fondo')).toBeHidden()
    await page.getByRole('button', { name: 'Crear un tag nuevo' }).click()
    await page.getByLabel('Nombre del tag nuevo').fill('Farmacia')
    await page.getByLabel('Nombre del tag nuevo').press('Enter')
    await expect(page.getByLabel('Tag', { exact: true }).locator('option:checked')).toHaveText(
      'Farmacia',
    )
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByText('Gasto registrado')).toBeVisible()

    expect(escrituras('/rest/v1/rpc/crear_tag')[0].cuerpo).toEqual({
      p_nombre: 'Farmacia',
      p_periodo_id: 'p-1',
    })
    const [alta] = escrituras('/rest/v1/movimientos')
    expect(alta.cuerpo[0].categoria_mensual_id).toMatch(/^c-cp-/)

    const grafico = page.getByRole('region', { name: 'En qué se fue la plata' })
    await expect(grafico.getByRole('button', { name: /Super.*80 %/ })).toBeVisible()
    await grafico.getByRole('button', { name: /Farmacia.*20 %/ }).click()
    await expect(page.getByRole('heading', { name: 'Gastos de Farmacia' })).toBeVisible()
    await expect(page.getByText('Ibuprofeno')).toBeVisible()
  })

  test('guardar en un frasco sale de la plata disponible', async ({ page }) => {
    await page.goto(`#/mes/${PERIODO}`)
    await page.getByRole('button', { name: 'Guardar en un frasco' }).click()
    const origen = page.getByLabel('De dónde sale')
    await expect(origen.locator('option')).toHaveCount(1)
    await expect(origen).toContainText(/Plata disponible \(hay \$\s?260\.000,00\)/)
    await page.getByLabel('Monto').fill('60000')
    await page.getByRole('button', { name: 'Guardar en el frasco' }).click()
    await expect(page.getByText(/Guardaste/)).toBeVisible()
    await expect(page.getByText(/\$\s?200\.000,00/)).toBeVisible()
    expect(escrituras('/rest/v1/rpc/mover_plata_frasco')[0].cuerpo.p_monto).toBe(60000)
  })

  test('crear y borrar tags desde Configuración', async ({ page }) => {
    await page.goto('#/configuracion')
    await page.getByLabel('Tag nuevo').fill('Mascotas')
    await page.getByRole('button', { name: 'Agregar' }).click()
    await expect(page.getByText('Mascotas')).toBeVisible()
    await page.getByRole('button', { name: 'Eliminar el tag Electro' }).click()
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
    await expect.poll(() => escrituras('/rest/v1/categorias_plantilla').length).toBe(1)
  })
})

test('con fondos, Análisis también muestra el gasto por categoría', async ({ page }) => {
  await page.goto(`#/analytics/${PERIODO}`)
  const grafico = page.getByRole('region', { name: 'Gastos por categoría' })
  await expect(grafico.getByText('Super')).toBeVisible()
  await expect(grafico.getByText('100 %')).toBeVisible()
})

test('sin fondos, abonar a una deuda baja la plata disponible', async ({ page }) => {
  backend.datos.usaFondos = false
  await page.goto('#/deudas')
  await page.getByRole('button', { name: 'Nueva deuda' }).click()
  await page.getByLabel('A quién o qué le debés').fill('Préstamo')
  await page.getByLabel(/Cuánto debés hoy/).fill('80000')
  await page.getByRole('button', { name: 'Cargar deuda' }).click()
  await page.getByRole('button', { name: 'Cargar gasto' }).click()
  await page.getByRole('radio', { name: 'Abonar deuda' }).click()
  await page.getByLabel('Monto').fill('30000')
  await page.getByRole('button', { name: 'Abonar', exact: true }).click()
  await expect(page.getByText(/Abonaste .*30\.000,00 a Préstamo/)).toBeVisible()

  await page.goto(`#/mes/${PERIODO}`)
  // Eran 260.000: baja el pago y se dice a dónde fue.
  await expect(page.getByText(/\$\s?230\.000,00/)).toBeVisible()
  await expect(page.getByText(/Más \$\s?30\.000,00 que pagaste de deudas/)).toBeVisible()
})

test('en el celular, «Más» abre el resto de las secciones', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'la barra de abajo es del celular')
  await page.goto(`#/mes/${PERIODO}`)
  await page.getByRole('button', { name: 'Más', exact: true }).click()
  await page.getByRole('link', { name: 'Deudas' }).click()
  await expect(page.getByRole('heading', { name: 'Deudas', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Más secciones' })).toBeHidden()
})
