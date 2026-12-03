import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('Transferencias muestra el tipo de cada cuenta y reconoce Efectivo', () => {
  const transfers = read('src/pages/Transferencias.jsx')
  const accounts = read('src/pages/Cuentas.jsx')
  const api = read('api/cuentas.js')

  assert.match(accounts, /value: 'cash', label: 'Efectivo'/)
  assert.match(api, /'cash'/)
  assert.match(transfers, /cash: 'Efectivo'/)
  assert.match(transfers, /accounts\.some\(isCashAccount\)/)
  assert.match(transfers, /normalizeAccountType\(account\.accountType\)/)
  assert.equal((transfers.match(/accountOptionLabel\(account\)/g) || []).length, 3)
  assert.match(transfers, /No tienes una cuenta de efectivo activa/)
  assert.match(transfers, /crea una cuenta de tipo «Efectivo» o reactívala/)
})

test('Gestión financiera agrupa sus tres áreas con accesos directos', () => {
  const settings = read('src/pages/Configuracion.jsx')
  const paymentsSection = read('src/components/configuracion/PagosFijosSection.jsx')
  const budgetsSection = read('src/components/configuracion/PresupuestosSection.jsx')
  const installmentsSection = read('src/components/configuracion/ComprasCuotasSection.jsx')
  assert.match(paymentsSection, /id="pagos-fijos"/)
  assert.match(settings, /href="#pagos-fijos"/)
  assert.match(budgetsSection, /id="presupuestos-mensuales"/)
  assert.match(settings, /href="#presupuestos-mensuales"/)
  assert.match(installmentsSection, /id="compras-cuotas"/)
  assert.match(settings, /href="#compras-cuotas"/)
  const budgets = settings.indexOf('<PresupuestosSection')
  const installments = settings.indexOf('<ComprasCuotasSection')
  assert.ok(budgets > 0 && budgets < installments)
  assert.match(settings, /<h1[^>]*>Gestión financiera<\/h1>/)
  assert.match(settings, /Acciones rápidas/)
  assert.match(settings, /Próximo periodo/)

  const newBudgetButton = budgetsSection.indexOf('onClick={abrirNuevoPresupuesto}')
  assert.ok(newBudgetButton >= 0, 'El botón para crear presupuestos debe estar presente')
  assert.match(
    budgetsSection.slice(newBudgetButton, newBudgetButton + 500),
    /Nuevo presupuesto/,
    'El botón debe mostrar la etiqueta «Nuevo presupuesto»'
  )
})

test('Mis cuentas permite eliminar solo cuentas sin registros asociados', () => {
  const page = read('src/pages/Cuentas.jsx')
  const api = read('api/cuentas.js')

  assert.match(page, /method: 'DELETE'/)
  assert.ok(page.includes('onDelete={deleteAccount}'))
  assert.match(page, /Solo se podrá borrar si no tiene movimientos ni registros asociados/)
  assert.match(api, /req\.method === 'DELETE'/)
  assert.match(api, /\.delete\(\)/)
  assert.ok(api.includes("deleteError?.code === '23503'"))
  assert.match(api, /Desactívala para conservar todo su historial/)
})


test('Los diálogos financieros gestionan foco y permiten cerrar con Escape', () => {
  const focusHook = read('src/lib/useDialogFocus.js')
  const expenses = read('src/components/gastos/TablaGastos.jsx')
  const incomes = read('src/components/ingresos/TablaIngresos.jsx')
  const settings = read('src/pages/Configuracion.jsx')

  assert.match(focusHook, /event\.key === 'Escape'/)
  assert.match(focusHook, /\.finance-select-menu, \[data-finance-date-picker-dialog=/)
  assert.match(read('src/components/ui/FinanceDatePicker.jsx'), /data-finance-date-picker-dialog="true"/)
  assert.match(focusHook, /onClose\(\)/)
  assert.match(focusHook, /last\.focus\(\)/)
  assert.match(focusHook, /previousFocus\?\.focus\?\.\(\)/)
  assert.match(expenses, /import \{ useDialogFocus \} from '@\/lib\/useDialogFocus'/)
  assert.match(expenses, /useDialogFocus\(formOpen, closeExpenseForm\)/)
  assert.match(incomes, /import \{ useDialogFocus \} from '@\/lib\/useDialogFocus'/)
  assert.match(incomes, /useDialogFocus\(formOpen, closeIncomeForm\)/)
  assert.match(settings, /useDialogFocus\(Boolean\(pagoFijoDialog\), closePagoFijoDialog\)/)
  assert.match(settings, /useDialogFocus\(Boolean\(pagoCuotaDialog\), closePagoCuotaDialog\)/)
})


test('Configuración mantiene formularios separados de pagos fijos y compras a cuotas', () => {
  const fixedForm = read('src/components/configuracion/PagoFijoForm.jsx')
  const installmentForm = read('src/components/configuracion/CompraCuotasForm.jsx')

  assert.match(fixedForm, /pago-fijo-notificacion/)
  assert.match(fixedForm, /Recordarme este pago/)
  assert.match(installmentForm, /ref=\{cuotasFormRef\}/)
  assert.match(installmentForm, /aria-busy=\{guardandoCompraCuotas\}/)
  assert.match(installmentForm, /Sistema de cuotas variables/)
  assert.match(installmentForm, /guardarCompraCuotas/)
})


test('el formulario de ingresos tiene diálogo accesible y gestión de foco', () => {
  const page = read('src/components/ingresos/TablaIngresos.jsx')
  const form = read('src/components/ingresos/IncomeFormDialog.jsx')

  assert.match(page, /useDialogFocus\(formOpen, closeIncomeForm\)/)
  assert.match(page, /<IncomeFormDialog/)
  assert.match(form, /ref=\{formDialogRef\}/)
  assert.match(form, /role="dialog"/)
  assert.match(form, /aria-modal="true"/)
  assert.match(form, /aria-labelledby="income-dialog-title"/)
  assert.match(form, /Importe \(€\)/)
  assert.match(form, /Selecciona una cuenta/)
})
