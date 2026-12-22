import { test, expect } from '@playwright/test'

async function cleanupE2eExpenses(page) {
  // Use the authenticated application API and its secure Edge Function, not
  // direct SQL or UI selectors, to void only this test's own Preview records.
  const accessToken = await page
    .evaluate(() => {
      const key = Object.keys(localStorage).find((name) =>
        name.endsWith('-auth-token'),
      )
      if (!key) return null
      try {
        const session = JSON.parse(localStorage.getItem(key) || '{}')
        return (
          session.access_token || session.currentSession?.access_token || null
        )
      } catch {
        return null
      }
    })
    .catch(() => null)
  if (!accessToken) return

  const authorization = 'Bearer ' + accessToken
  const expensesResponse = await page.request.get(
    'http://localhost:5173/api/gastos',
    {
      headers: { Authorization: authorization },
      timeout: 10_000,
    },
  )
  if (!expensesResponse.ok())
    throw new Error(
      'No se pudieron leer los gastos para limpiar los registros E2E.',
    )
  const expenses = await expensesResponse.json()
  const testExpenses = (Array.isArray(expenses) ? expenses : []).filter(
    (expense) => String(expense.concepto || '').startsWith('E2E Finanzas '),
  )

  for (const expense of testExpenses) {
    const response = await page.request.post(
      process.env.VITE_SUPABASE_URL + '/functions/v1/finance-management-write',
      {
        headers: {
          apikey: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: authorization,
        },
        data: {
          path: '/api/gastos',
          method: 'DELETE',
          body: { id: expense.id },
        },
        timeout: 10_000,
      },
    )
    if (!response.ok()) {
      throw new Error(
        'No se pudo anular el movimiento de prueba ' +
          expense.id +
          ': ' +
          (await response.text()),
      )
    }
  }
}

test.afterEach(async ({ page }) => {
  // If the flow fails after creating the movement, void only records with
  // this test's exclusive prefix in Preview.
  await cleanupE2eExpenses(page).catch(() => {})
})

test('inicia sesión, crea, edita, filtra por mes y anula un gasto en Preview', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const email = process.env.PREVIEW_E2E_EMAIL
  const password = process.env.PREVIEW_E2E_PASSWORD
  expect(email, 'Falta PREVIEW_E2E_EMAIL').toBeTruthy()
  expect(password, 'Falta PREVIEW_E2E_PASSWORD').toBeTruthy()

  const browserDiagnostics = []
  page.on('pageerror', (error) =>
    browserDiagnostics.push('pageerror: ' + error.message),
  )
  page.on('console', (message) => {
    if (message.type() === 'error')
      browserDiagnostics.push('console: ' + message.text())
  })
  page.on('requestfailed', (request) => {
    browserDiagnostics.push(
      'requestfailed: ' +
        request.method() +
        ' ' +
        request.url() +
        ' ' +
        (request.failure()?.errorText || ''),
    )
  })

  // The one-time "Primeros pasos" assistant would change the test account (AI consent,
  // cash account). Mark it as already seen in this browser only, before the app loads.
  await page.addInitScript(() => {
    const getItem = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      if (String(key).startsWith('finanzas:first-steps:v1:')) return 'skipped'
      return getItem.call(this, key)
    }
  })

  await page.goto('/')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).last().click()
  await expect(
    page.getByRole('heading', { name: 'Resumen financiero' }),
  ).toBeVisible({ timeout: 60_000 })

  // Dismiss only the optional browser-notification onboarding in this clean test browser.
  const notificationWelcome = page
    .getByRole('dialog')
    .filter({ hasText: 'Configura tus avisos en el ordenador' })
  if (await notificationWelcome.isVisible().catch(() => false)) {
    await notificationWelcome
      .getByRole('button', { name: 'Continuar sin activar ahora' })
      .click()
    await expect(notificationWelcome).toHaveCount(0)
  }

  // Available money falls when the expense is recorded and returns when it is voided.
  const summaryMetric = () =>
    page.getByRole('region', { name: 'Dinero disponible' }).first()

  // Remove only leftovers from earlier runs before capturing the initial dashboard total.
  await cleanupE2eExpenses(page)
  await page
    .getByRole('button', { name: /Resumen general/ })
    .first()
    .click()
  const initialSummary = await summaryMetric().innerText()

  await page
    .getByRole('button', { name: /Gastos/ })
    .first()
    .click()
  // El alta se abre desde el botón «Añadir» de la cabecera, que despliega un menú.
  const addButton = page.getByRole('button', { name: 'Añadir', exact: true })
  await expect(addButton).toBeVisible()
  await addButton.click()
  const addMenu = page.getByRole('menu', { name: 'Añadir movimiento' })
  await expect(addMenu).toBeVisible()
  await addMenu.getByRole('menuitem', { name: /Registrar gasto/ }).click()
  await expect(
    page.getByRole('dialog', { name: 'Registrar gasto' }),
    'El formulario de gasto debe abrirse desde el menú Añadir: ' +
      JSON.stringify(browserDiagnostics),
  ).toBeVisible({ timeout: 15_000 })

  const dialog = page.getByRole('dialog')
  const description = 'E2E Finanzas ' + Date.now()
  await dialog.getByLabel('Concepto').fill(description)
  await dialog.getByLabel('Importe (€)').fill('0.13')

  // Las cuentas son botones de opción; se elige la primera activa.
  const accounts = dialog.getByRole('radiogroup', {
    name: /¿De qué cuenta salió el dinero/,
  })
  const selectableAccount = accounts
    .locator('[role="radio"]:not([disabled])')
    .first()
  await expect(
    selectableAccount,
    'El usuario E2E debe tener una cuenta activa en Preview',
  ).toBeVisible()
  await selectableAccount.click()
  await expect(selectableAccount).toHaveAttribute('aria-checked', 'true')

  const formState = await dialog.evaluate((form) => ({
    valid: form.checkValidity(),
    invalidFields: Array.from(form.querySelectorAll(':invalid')).map(
      (field) => ({
        tag: field.tagName,
        type: field.getAttribute('type'),
        name: field.getAttribute('name'),
        value: field.value,
        required: field.required,
        validationMessage: field.validationMessage,
      }),
    ),
  }))
  expect(
    formState.valid,
    'El formulario no supera la validación HTML: ' +
      JSON.stringify({ formState, browserDiagnostics }),
  ).toBeTruthy()

  const [createResponse] = await Promise.all([
    page
      .waitForResponse(
        (response) => {
          const request = response.request()
          if (
            !response
              .url()
              .includes('/functions/v1/finance-management-write') ||
            request.method() !== 'POST'
          )
            return false
          try {
            const payload = request.postDataJSON()
            return payload?.path === '/api/gastos' && payload?.method === 'POST'
          } catch {
            return false
          }
        },
        { timeout: 15_000 },
      )
      .catch(async (error) => {
        const liveState = await dialog
          .evaluate((form) => ({
            text: form.innerText(),
            valid: form.checkValidity(),
            invalidFields: Array.from(form.querySelectorAll(':invalid')).map(
              (field) => ({
                tag: field.tagName,
                type: field.getAttribute('type'),
                value: field.value,
                validationMessage: field.validationMessage,
              }),
            ),
          }))
          .catch(() => null)
        throw new Error(
          'No apareció la petición segura al registrar el gasto. ' +
            JSON.stringify({
              formState,
              liveState,
              browserDiagnostics,
              cause: error.message,
            }),
        )
      }),
    dialog.getByRole('button', { name: 'Registrar gasto' }).click(),
  ])
  const createResult = await createResponse.json()
  expect(
    createResponse.ok(),
    `No se pudo registrar el gasto: ${JSON.stringify(createResult)}`,
  ).toBeTruthy()
  await expect(
    dialog,
    'El formulario debe cerrarse después de guardar correctamente',
  ).toBeHidden()
  await expect(page.getByText(description, { exact: true })).toBeVisible()

  await page
    .getByRole('button', { name: /Resumen general/ })
    .first()
    .click()
  await expect
    .poll(async () => summaryMetric().innerText())
    .not.toBe(initialSummary)

  await page
    .getByRole('button', { name: /Gastos/ })
    .first()
    .click()
  await page
    .getByRole('button', { name: 'Editar gasto ' + description })
    .click()
  const editDialog = page.getByRole('dialog')
  await editDialog.getByLabel('Importe (€)').fill('0.14')
  const [editResponse] = await Promise.all([
    page.waitForResponse(
      (response) => {
        const request = response.request()
        if (
          !response.url().includes('/functions/v1/finance-management-write') ||
          request.method() !== 'POST'
        )
          return false
        try {
          const payload = request.postDataJSON()
          return payload?.path === '/api/gastos' && payload?.method === 'PATCH'
        } catch {
          return false
        }
      },
      { timeout: 15_000 },
    ),
    editDialog.getByRole('button', { name: 'Guardar cambios' }).click(),
  ])
  expect(
    editResponse.ok(),
    'El backend seguro debe aceptar la edición del gasto',
  ).toBeTruthy()
  await expect(
    editDialog,
    'El formulario de edición debe cerrarse tras guardar',
  ).toBeHidden({ timeout: 15_000 })
  await expect(
    page.getByRole('listitem').filter({ hasText: description }),
  ).toBeVisible()

  const periodTabs = page.getByRole('tablist', { name: 'Periodo' })
  await periodTabs.getByRole('tab', { name: 'Año' }).click()
  await expect(
    page.getByRole('listitem').filter({ hasText: description }),
  ).toBeVisible()
  await periodTabs.getByRole('tab', { name: 'Mes' }).click()
  await expect(
    page.getByRole('listitem').filter({ hasText: description }),
  ).toBeVisible()

  // Anular se hace desde el formulario de edición del gasto.
  await page
    .getByRole('button', { name: 'Editar gasto ' + description })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Anular gasto', exact: true })
    .click()
  const confirmation = page.getByRole('alertdialog')
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Anular gasto' }).click()
  await expect(
    page.getByRole('listitem').filter({ hasText: description }),
  ).toHaveCount(0)

  await page
    .getByRole('button', { name: /Resumen general/ })
    .first()
    .click()
  await expect
    .poll(async () => summaryMetric().innerText())
    .toBe(initialSummary)
})
