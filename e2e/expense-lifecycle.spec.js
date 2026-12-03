import { test, expect } from '@playwright/test'

async function cleanupE2eExpenses(page) {
  // Close an unfinished expense form/confirmation first so its overlay cannot
  // intercept the navigation or cleanup clicks after a failed test.
  const pendingConfirmation = page.getByRole('alertdialog')
  if (await pendingConfirmation.isVisible().catch(() => false)) {
    await pendingConfirmation.getByRole('button', { name: 'Anular gasto' }).click({ timeout: 4_000 }).catch(() => {})
  }
  const closeForm = page.getByRole('button', { name: 'Cerrar formulario' })
  if (await closeForm.isVisible().catch(() => false)) {
    await closeForm.click({ timeout: 4_000 }).catch(() => {})
  }

  const expensesNavigation = page.getByRole('button', { name: /Gastos/ }).first()
  if (!(await expensesNavigation.isVisible().catch(() => false))) return
  await expensesNavigation.click({ timeout: 4_000 })

  const staleButtons = page.locator('button[aria-label^="Anular gasto E2E Finanzas "]')
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const staleButton = staleButtons.first()
    if (!(await staleButton.isVisible().catch(() => false))) break
    const label = await staleButton.getAttribute('aria-label')
    await staleButton.click({ timeout: 4_000 })
    const confirmation = page.getByRole('alertdialog')
    await confirmation.getByRole('button', { name: 'Anular gasto' }).click({ timeout: 4_000 })
    await expect(page.locator('button[aria-label="' + label + '"]')).toHaveCount(0, { timeout: 4_000 })
  }
}

test.afterEach(async ({ page }) => {
  // Si el flujo falla tras crear el movimiento, retira solo los registros
  // identificados con el prefijo exclusivo de esta prueba E2E en Preview.
  await cleanupE2eExpenses(page).catch(() => {})
})

test('inicia sesión, crea, edita, filtra por mes y anula un gasto en Preview', async ({ page }) => {
  test.setTimeout(60_000)
  const email = process.env.PREVIEW_E2E_EMAIL
  const password = process.env.PREVIEW_E2E_PASSWORD
  expect(email, 'Falta PREVIEW_E2E_EMAIL').toBeTruthy()
  expect(password, 'Falta PREVIEW_E2E_PASSWORD').toBeTruthy()

  const browserDiagnostics = []
  page.on('pageerror', (error) => browserDiagnostics.push('pageerror: ' + error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') browserDiagnostics.push('console: ' + message.text())
  })
  page.on('requestfailed', (request) => {
    browserDiagnostics.push('requestfailed: ' + request.method() + ' ' + request.url() + ' ' + (request.failure()?.errorText || ''))
  })

  await page.goto('/')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).last().click()
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible({ timeout: 60_000 })

  // Playwright usa un navegador limpio: descarta el onboarding opcional de avisos web
  // para poder probar las pantallas financieras. No omite autenticación ni bloqueos de seguridad.
  const notificationWelcome = page.getByRole('dialog').filter({ hasText: 'Configura tus avisos en el ordenador' })
  if (await notificationWelcome.isVisible().catch(() => false)) {
    await notificationWelcome.getByRole('button', { name: 'Continuar sin activar ahora' }).click()
    await expect(notificationWelcome).toHaveCount(0)
  }

  const summaryMetric = () => page.locator('article').filter({ hasText: 'Gastos totales del mes' }).first()

  // Limpia únicamente residuos de ejecuciones anteriores del mismo test antes
  // de capturar el total inicial del dashboard.
  await cleanupE2eExpenses(page)
  await page.getByRole('button', { name: /Resumen general/ }).first().click()
  const initialSummary = await summaryMetric().innerText()

  await page.getByRole('button', { name: /Gastos/ }).first().click()
  await expect(page.getByRole('button', { name: 'Nuevo gasto' })).toBeVisible()
  await page.getByRole('button', { name: 'Nuevo gasto' }).click()

  const dialog = page.getByRole('dialog')
  const description = 'E2E Finanzas ' + Date.now()
  await dialog.getByLabel('Concepto').fill(description)
  await dialog.getByLabel('Importe (€)').fill('0.13')

  const account = dialog.getByRole('button', { name: /¿De qué cuenta salió el dinero/ })
  await account.click()
  // FinanceSelect también expone el placeholder como role=option; no debe elegirse
  // porque mantiene vacío el valor requerido y bloquea el submit del formulario.
  const selectableAccount = page.getByRole('option').filter({ hasText: / · [A-Z]{3}$/ }).first()
  await expect(selectableAccount, 'El usuario E2E debe tener una cuenta activa en Preview').toBeVisible()
  await selectableAccount.click()

  const formState = await dialog.evaluate((form) => ({
    valid: form.checkValidity(),
    invalidFields: Array.from(form.querySelectorAll(':invalid')).map((field) => ({
      tag: field.tagName,
      type: field.getAttribute('type'),
      name: field.getAttribute('name'),
      value: field.value,
      required: field.required,
      validationMessage: field.validationMessage,
      ariaLabel: field.getAttribute('aria-label'),
    })),
    submitDisabled: Boolean(form.querySelector('button[type="submit"]')?.disabled),
  }))
  expect(formState.valid, 'El formulario no supera la validación HTML: ' + JSON.stringify({ formState, browserDiagnostics })).toBeTruthy()

  const [createResponse] = await Promise.all([
    page.waitForResponse((response) => {
      const request = response.request()
      if (!response.url().includes('/functions/v1/finance-management-write') || request.method() !== 'POST') {
        return false
      }
      try {
        const payload = request.postDataJSON()
        return payload?.path === '/api/gastos' && payload?.method === 'POST'
      } catch {
        return false
      }
    }, { timeout: 15_000 }).catch(async (error) => {
      const liveState = await dialog.evaluate((form) => ({
        text: form.innerText(),
        valid: form.checkValidity(),
        invalidFields: Array.from(form.querySelectorAll(':invalid')).map((field) => ({
          tag: field.tagName,
          type: field.getAttribute('type'),
          name: field.getAttribute('name'),
          value: field.value,
          validationMessage: field.validationMessage,
        })),
        submitText: form.querySelector('button[type="submit"]')?.innerText,
      })).catch(() => null)
      throw new Error('No apareció la petición segura al registrar el gasto. ' + JSON.stringify({ formState, liveState, browserDiagnostics, cause: error.message }))
    }),
    dialog.getByRole('button', { name: 'Registrar gasto' }).click(),
  ])
  const createResult = await createResponse.json()
  expect(createResponse.ok(), `No se pudo registrar el gasto: ${JSON.stringify(createResult)}`).toBeTruthy()
  await expect(dialog, 'El formulario debe cerrarse después de guardar correctamente').toBeHidden()
  const movement = page.getByText(description, { exact: true })
  await expect(movement).toBeVisible()
  await expect(page.locator('[aria-label="Filtros de gastos"]')).toContainText('1 filtro activo')

  await page.getByRole('button', { name: /Resumen general/ }).first().click()
  await expect.poll(async () => summaryMetric().innerText()).not.toBe(initialSummary)

  await page.getByRole('button', { name: /Gastos/ }).first().click()
  await page.getByRole('button', { name: 'Editar gasto ' + description }).click()
  const editDialog = page.getByRole('dialog')
  await editDialog.getByLabel('Importe (€)').fill('0.14')
  await editDialog.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(editDialog, 'El formulario de edición debe cerrarse tras guardar').toBeHidden({ timeout: 15_000 })
  await expect(page.getByRole('listitem').filter({ hasText: description })).toBeVisible()

  const period = page.locator('[aria-label="Filtros de gastos"] label').filter({ hasText: 'Periodo' }).getByRole('button')
  await period.click()
  await page.getByRole('option', { name: 'Todos los meses' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: description })).toBeVisible()
  await period.click()
  const currentMonth = new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Madrid',
  }).format(new Date())
  await page.getByRole('option', { name: new RegExp(currentMonth, 'i') }).click()
  await expect(page.getByRole('listitem').filter({ hasText: description })).toBeVisible()

  await page.getByRole('button', { name: 'Anular gasto ' + description }).click()
  const confirmation = page.getByRole('alertdialog')
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Anular gasto' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: description })).toHaveCount(0)

  await page.getByRole('button', { name: /Resumen general/ }).first().click()
  await expect.poll(async () => summaryMetric().innerText()).toBe(initialSummary)
})
