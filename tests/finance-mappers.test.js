import test from 'node:test'
import assert from 'node:assert/strict'
import {
  roundMoney,
  dateOnly,
  frequencyToDb,
  frequencyFromDb,
  transactionForUi,
  fixedPaymentForUi,
  installmentPlanForUi,
} from '../server/finance.js'

test('normaliza importes, fechas y frecuencias sin perder el formato de Finanzas', () => {
  assert.equal(roundMoney(1.005), 1.01)
  assert.equal(roundMoney(null), 0)
  assert.equal(dateOnly('2026-12-03T22:15:00Z'), '2026-12-03')
  assert.equal(dateOnly(null), null)
  assert.equal(frequencyToDb('quincenal'), 'biweekly')
  assert.equal(frequencyToDb('mensual'), 'monthly')
  assert.equal(frequencyToDb('cada-dos-meses'), 'monthly')
  assert.equal(frequencyFromDb('quarterly'), 'trimestral')
  assert.equal(frequencyFromDb('unknown'), 'unknown')
  assert.equal(frequencyFromDb(null), 'mensual')
})

test('mapea transacciones y pagos fijos al modelo que consume la interfaz', () => {
  assert.deepEqual(
    transactionForUi({
      id: 'expense-1',
      description: 'Compra',
      amount: '12.34',
      occurred_on: '2026-12-03T00:00:00Z',
      categories: { name: 'Alimentación' },
      payment_method: 'Tarjeta',
      accounts: { name: 'BBVA' },
      account_id: 'account-1',
    }),
    {
      id: 'expense-1',
      concepto: 'Compra',
      monto: 12.34,
      fecha: '2026-12-03',
      categoria: 'Alimentación',
      metodo: 'Tarjeta',
      cuenta: 'BBVA',
      cuentaId: 'account-1',
      origen: 'normal',
    },
  )
  assert.deepEqual(
    fixedPaymentForUi({
      id: 'fixed-1',
      name: 'Alquiler',
      amount: '385',
      payment_method: 'Transferencia',
      categories: { name: 'Vivienda' },
      frequency: 'monthly',
      next_due_on: '2027-01-01',
      status: 'active',
      notification_enabled: true,
      notes: 'Mensual',
    }),
    {
      id: 'fixed-1',
      nombre: 'Alquiler',
      monto: 385,
      metodo: 'Transferencia',
      categoria: 'Vivienda',
      frecuencia: 'mensual',
      fechaInicio: '2027-01-01',
      activo: true,
      notificacion: true,
      notas: 'Mensual',
      montoVariable: false,
      comerciosRecordados: [],
    },
  )
  const variable = fixedPaymentForUi({
    id: 'fixed-2',
    name: 'Luz',
    amount: '60.5',
    amount_mode: 'variable',
    merchant_patterns: ['eléctrica sur'],
    frequency: 'monthly',
    status: 'active',
  })
  assert.equal(variable.montoVariable, true)
  assert.deepEqual(variable.comerciosRecordados, ['eléctrica sur'])
})

test('ordena las cuotas y calcula el estado del plan a partir de sus movimientos', () => {
  const result = installmentPlanForUi(
    {
      id: 'plan-1',
      name: 'Ordenador',
      total_amount: '300',
      installments_total: 3,
      start_on: '2026-10-01',
      status: 'active',
      frequency: 'monthly',
      categories: { name: 'Tecnología' },
    },
    [
      {
        id: 'i-2',
        installment_number: 2,
        amount: '100',
        status: 'paid',
        transaction_id: 'expense-2',
        due_on: '2026-11-01',
        paid_on: '2026-11-02',
      },
      {
        id: 'i-1',
        installment_number: 1,
        amount: '80',
        status: 'paid',
        due_on: '2026-10-01',
      },
      {
        id: 'i-3',
        installment_number: 3,
        amount: '120',
        status: 'scheduled',
        due_on: '2026-12-01',
      },
    ],
  )
  assert.equal(result.concepto, 'Ordenador')
  assert.equal(result.cuotasPagadas, 2)
  assert.equal(result.montoPrimeraCuota, 80)
  assert.equal(result.montoUltimaCuota, 120)
  assert.equal(result.tipoCuotas, 'decrecientes')
  assert.equal(result.historialCuotas[0].numero, 1)
  assert.equal(result.historialCuotas[1].transactionId, 'expense-2')
  assert.equal(result.historialCuotas[2].fechaPrecision, 'day')
  assert.equal(result.activo, true)
  assert.equal(result.precioContado, null)
  const conContado = installmentPlanForUi(
    { id: 'plan-2', name: 'Sofá', total_amount: '600', cash_price: '549.90' },
    [],
  )
  assert.equal(conContado.precioContado, 549.9)
})
