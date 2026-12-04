import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateMonthForecast } from '../src/lib/dashboard-forecast.js'

test('un presupuesto de 200 con 80 ya gastados solo añade 120 a la previsión', () => {
  const result = calculateMonthForecast({
    month: '2026-12',
    budgets: [{ month: '2026-12', category: 'Alimentación', amount: 200 }],
    expenses: [{ fecha: '2026-12-01', categoria: 'Alimentación', monto: 80 }],
  })
  assert.equal(result.budgetPlanned, 200)
  assert.equal(result.budgetSpent, 80)
  assert.equal(result.budgetRemaining, 120)
  assert.equal(result.pendingTotal, 120)
})

test('una cuota o pago fijo de la misma categoría no se suma encima del presupuesto restante', () => {
  const result = calculateMonthForecast({
    month: '2026-12',
    budgets: [{ month: '2026-12', category: 'Alimentación', amount: 200 }],
    expenses: [{ fecha: '2026-12-01', categoria: 'Alimentación', monto: 80 }],
    fixedPayments: [{ activo: true, fechaInicio: '2026-12-10', frecuencia: 'mensual', monto: 40, categoria: 'Alimentación' }],
    installmentPlans: [{ activo: true, categoria: 'Alimentación', historialCuotas: [{ fecha: '2026-12-15', monto: 30, pagada: false }] }],
  })
  assert.equal(result.budgetRemaining, 120)
  assert.equal(result.fixedPending, 40)
  assert.equal(result.installmentPending, 30)
  assert.equal(result.pendingTotal, 120)
})

test('obligaciones sin presupuesto de su categoría se añaden aparte', () => {
  const result = calculateMonthForecast({
    month: '2026-12',
    fixedPayments: [{ activo: true, fechaInicio: '2026-12-10', frecuencia: 'mensual', monto: 40, categoria: 'Internet' }],
    installmentPlans: [{ activo: true, categoria: 'Electrónica', historialCuotas: [{ fecha: '2026-12-15', monto: 30, pagada: false }] }],
  })
  assert.equal(result.pendingTotal, 70)
})

test('no vuelve a contar cuotas pagadas ni pagos fijos ya registrados en el periodo', () => {
  const result = calculateMonthForecast({
    month: '2026-12',
    fixedPayments: [{ activo: true, fechaInicio: '2026-12-10', frecuencia: 'mensual', monto: 40, categoria: 'Internet', historialPagos: [{ periodo: '2026-12-10' }] }],
    installmentPlans: [{ activo: true, categoria: 'Electrónica', historialCuotas: [{ fecha: '2026-12-15', monto: 30, pagada: true }] }],
  })
  assert.equal(result.pendingTotal, 0)
})

test('una cuota vinculada a un gasto registrado no vuelve a figurar como pendiente aunque el estado llegue desactualizado', () => {
  const result = calculateMonthForecast({
    month: '2026-12',
    expenses: [{ id: 'expense-1', fecha: '2026-12-15', categoria: 'Electrónica', monto: 30 }],
    installmentPlans: [{
      activo: true,
      categoria: 'Electrónica',
      historialCuotas: [{
        installmentId: 'installment-1',
        fecha: '2026-12-15',
        monto: 30,
        pagada: false,
        transactionId: 'expense-1',
      }],
    }],
  })
  assert.equal(result.installmentPending, 0)
  assert.equal(result.pendingTotal, 0)
})

test('las deudas no afectan la previsión mensual', () => {
  const result = calculateMonthForecast({
    month: '2026-12',
    budgets: [{ month: '2026-12', category: 'Alimentación', amount: 200 }],
    expenses: [{ fecha: '2026-12-01', categoria: 'Alimentación', monto: 80 }],
    debts: [
      { direction: 'payable', status: 'active', dueOn: '2026-12-10', outstandingAmount: 450 },
      { direction: 'receivable', status: 'active', dueOn: '2026-12-12', outstandingAmount: 30 },
    ],
  })
  assert.equal(result.pendingTotal, 120)
  assert.equal(result.debtPending, undefined)
})
