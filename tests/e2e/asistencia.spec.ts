import { test, expect } from '@playwright/test'

test('Consultas públicas y acceso personal', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 })
  await page.goto('/piezas/wayra')
  await page.getByRole('button', { name: 'Disponibilidad', exact: true }).click()
  await expect(page.locator('.assist output')).toContainText('Disponibles ahora')
  await page.getByRole('heading', { name: 'Bolso Wayra' }).first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'reportes/asistencia/cliente.png' })
  await page.getByRole('button', { name: 'Precio', exact: true }).click()
  await expect(page.locator('.assist output')).toContainText('98')
  await page.getByRole('link', { name: /estado de mi pedido/ }).click()
  await expect(page).not.toHaveURL(/piezas/)
})

test('El artesano decide qué cambios aplicar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 })
  await page.goto('/perfiles')
  await page.getByRole('button', { name: /Elena Huamán/ }).click()
  await expect(page).toHaveURL(/\/artesano$/)
  await expect(page.locator('.projection small')).toBeVisible()
  if (process.env.ANDESFEST_SALES_SAMPLE === '1') {
    await expect(page.locator('.projection')).toContainText('8 unidades estimadas')
    await page.screenshot({ path: 'reportes/asistencia/pronostico-ejemplo.png' })
  } else await page.screenshot({ path: 'reportes/asistencia/ventas.png' })
  await page.goto('/artesano/productos/wayra')
  const input = page.locator('textarea[name=description]')
  await input.fill('bolso tejido a mano.   incluye una correa ajustable')
  await page.getByRole('button', { name: 'Mejorar descripción' }).click()
  const live = process.env.ANDESFEST_AI === '1'
  if (live) await expect(page.getByLabel('Descripción sugerida')).toBeVisible({ timeout: 18000 })
  else
    await expect(page.getByLabel('Descripción sugerida')).toHaveValue(
      'Bolso tejido a mano. Incluye una correa ajustable.'
    )
  await page.getByRole('button', { name: 'Mejorar iluminación' }).click()
  await expect(page.getByText('Usar copia')).toBeVisible()
  await page
    .getByAltText('Portada ajustada')
    .evaluate((img) => (img as unknown as { decode(): Promise<void> }).decode())
  await page.setViewportSize({ width: 1440, height: 1430 })
  await page.screenshot({
    path: live ? 'reportes/asistencia/ia.png' : 'reportes/asistencia/vendedor.png',
  })
  if (live) {
    await expect(page.locator('.assist strong').filter({ hasText: 'Workers AI' })).toHaveCount(2)
    return
  }
  await page.getByText('Conservar original').click()
  await expect(page.getByAltText('Portada ajustada')).toHaveCount(0)
  await page.getByText('Usar descripción').click()
  await expect(input).toHaveValue('Bolso tejido a mano. Incluye una correa ajustable.')
  await page.getByRole('button', { name: 'Mejorar iluminación' }).click()
  await page.getByText('Usar copia').click()
  await expect(page.getByAltText('Foto seleccionada')).toHaveAttribute('src', /media\/killa\//)
})
