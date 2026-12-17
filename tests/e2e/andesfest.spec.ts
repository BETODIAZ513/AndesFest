import { test, expect, type Page } from '@playwright/test'

const web = 'https://andesfest-web.beto-diaz-27.workers.dev'
async function login(page: Page) {
  await page.goto('/perfiles')
  await page.getByRole('button', { name: /Mateo Paredes/ }).click()
  await expect(page).toHaveURL(/\/cuenta$/)
}
async function checkout(page: Page) {
  await login(page)
  await page.goto('/artesanias')
  await page.getByPlaceholder(/Bolso Wayra/).fill('Bolso Wayra')
  await page.locator('a[href="/piezas/wayra"]').first().click()
  await page.getByRole('button', { name: 'Agregar a la bolsa' }).click()
  await page.getByRole('button', { name: 'Iniciar pago' }).click()
  await expect(page).toHaveURL(/\/pago\//)
}

test('Compra con recojo y confirmación persistente', async ({ page }) => {
  await checkout(page)
  await page.getByRole('button', { name: /Simular pago de/ }).click()
  const title = page.getByRole('heading', { name: 'Pedido confirmado' })
  await expect(title).toBeVisible()
  await page.reload()
  await expect(title).toBeVisible()
  await expect(page.getByRole('heading', { name: /Bolso Wayra/ })).toBeVisible()
})
test('Pago rechazado permite recuperar la pieza', async ({ page }) => {
  await checkout(page)
  await page.getByRole('button', { name: 'Simular rechazo' }).click()
  await expect(page.getByText('Pago rechazado').first()).toBeVisible()
  await page.getByRole('button', { name: 'Volver a agregar a la bolsa' }).click()
  await expect(page.getByRole('button', { name: 'Iniciar pago' })).toBeEnabled()
})
test('Reserva de taller con emisión de entrada QR', async ({ page }) => {
  await login(page)
  await page.goto('/agenda')
  await page.locator('a[href="/eventos/retablo"]').first().click()
  await page
    .getByRole('link', { name: /Reservar/ })
    .first()
    .click()
  await page.getByRole('button', { name: 'Reservar y pasar al pago' }).click()
  await page.getByRole('button', { name: /Simular pago de/ }).click()
  await expect(page.getByRole('heading', { name: 'Entrada confirmada' })).toBeVisible()
  await expect(page.locator('.ticket-code svg').first()).toBeVisible()
  await expect(page.getByText('Entrada de un solo uso')).toBeVisible()
})
test('Cloudflare · catálogo móvil y acceso protegido', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(web + '/artesanias')
  await page.getByPlaceholder(/Bolso Wayra/).fill('Bolso Wayra')
  await page.locator('a[href="/piezas/wayra"]').first().click()
  await expect(page.getByRole('heading', { name: 'Bolso Wayra' })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Demostración de AndesFest')
  await page.getByRole('button', { name: 'Agregar a la bolsa' }).click()
  await expect(page).toHaveURL(/iniciar-sesion/)
  await expect(
    page.frameLocator('iframe[src*="accounts.google.com/gsi/button"]').getByRole('button')
  ).toBeVisible()
  await expect(page.locator('body')).not.toContainText('esta demostración')
})
test('Cloudflare · portada y mapa de la feria', async ({ page }) => {
  await page.goto(web)
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('.cloud-note')).toHaveCount(0)
  await page.locator('a[href="/eventos/feria"]').first().click()
  await page.locator('a[href="/eventos/feria/mapa"]').first().click()
  await expect(page.getByRole('heading', { name: 'Mapa y recojo' })).toBeVisible()
})
