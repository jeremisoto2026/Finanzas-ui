import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bankSourceKeyForPackage,
  buildBankAccountProvisioningPlan,
  getBankAppDescriptor,
} from '../src/lib/bank-account-provisioning.js'

const accounts = [
  {
    id: 'bbva-id',
    name: 'BBVA',
    institution: 'BBVA',
    is_active: true,
    opening_balance: 125.5,
    balance: 310.75,
  },
  {
    id: 'revolut-id',
    name: 'Revolut',
    institution: 'Revolut',
    is_active: true,
    opening_balance: 284,
  },
  {
    id: 'cash-id',
    name: 'Efectivo',
    institution: null,
    is_active: true,
    opening_balance: 40,
  },
  {
    id: 'bank-old-id',
    name: 'Cuenta principal',
    institution: 'CaixaBank',
    is_active: false,
    opening_balance: 73,
  },
]

test('BBVA y Revolut reutilizan sus cuentas manuales y no proponen duplicados', () => {
  const plan = buildBankAccountProvisioningPlan({
    apps: [
      { packageName: 'com.bbva.bbvacontigo', label: 'BBVA' },
      { packageName: 'com.revolut.revolut', label: 'Revolut' },
    ],
    accounts,
  })

  assert.equal(plan.length, 2)
  assert.equal(plan[0].account.id, 'bbva-id')
  assert.equal(plan[0].match, 'account-name')
  assert.equal(plan[0].account.balance, 310.75)
  assert.equal(plan[1].account.id, 'revolut-id')
  assert.equal(plan[1].match, 'account-name')
  assert.equal(plan.filter((item) => item.match === 'create').length, 0)
})

test('el plan conserva el saldo actual calculado para prellenar la cuenta reutilizada', () => {
  const plan = buildBankAccountProvisioningPlan({
    apps: [{ packageName: 'com.bbva.bbvacontigo', label: 'BBVA' }],
    accounts: [
      {
        id: 'bbva-id',
        name: 'BBVA',
        institution: 'BBVA',
        balance: 742.35,
        isActive: true,
      },
    ],
  })

  assert.equal(plan[0].account.balance, 742.35)
  assert.equal(plan[0].match, 'account-name')
})

test('una vinculación existente tiene prioridad sobre los nombres de las cuentas', () => {
  const plan = buildBankAccountProvisioningPlan({
    apps: [{ packageName: 'com.bbva.bbvacontigo', label: 'BBVA' }],
    accounts,
    mappings: [{ source_app: 'bbva', account_id: 'cash-id', is_active: true }],
  })

  assert.equal(plan[0].account.id, 'cash-id')
  assert.equal(plan[0].match, 'existing-mapping')
})

test('reutiliza una coincidencia única por entidad incluso si la cuenta está inactiva', () => {
  const plan = buildBankAccountProvisioningPlan({
    apps: [
      {
        packageName: 'es.lacaixa.mobile.android.newwapicon',
        label: 'CaixaBank',
      },
    ],
    accounts,
  })

  assert.equal(plan[0].account.id, 'bank-old-id')
  assert.equal(plan[0].account.is_active, false)
  assert.equal(plan[0].match, 'institution')
})

test('crea el descriptor bancario de otras apps financieras autorizadas', () => {
  const descriptor = getBankAppDescriptor({
    packageName: 'com.example.financeapp',
    label: 'Wallet Finanzas',
    manuallyAuthorized: true,
  })
  assert.equal(descriptor.sourceApp, 'android:com.example.financeapp')
  assert.equal(descriptor.sourceLabel, 'Wallet Finanzas')
  assert.equal(descriptor.accountType, 'digital_wallet')
})

test('no convierte apps desconocidas en fuentes financieras sin autorización', () => {
  assert.equal(
    getBankAppDescriptor({
      packageName: 'com.example.social',
      label: 'Social',
    }),
    null,
  )
  const plan = buildBankAccountProvisioningPlan({
    apps: [{ packageName: 'com.example.social', label: 'Social' }],
    accounts,
  })
  assert.equal(plan.length, 0)
})

test('los identificadores de origen mantienen compatibilidad con BBVA y Revolut', () => {
  assert.equal(bankSourceKeyForPackage('com.bbva.bbvacontigo'), 'bbva')
  assert.equal(bankSourceKeyForPackage('com.revolut.revolut'), 'revolut')
  assert.equal(
    bankSourceKeyForPackage('com.example.bank'),
    'android:com.example.bank',
  )
})

test('Google Wallet aparece en Apps del banco pero no crea cuenta ni pide saldo', () => {
  const wallet = {
    packageName: 'com.google.android.apps.walletnfcrel',
    label: 'Wallet',
  }
  const descriptor = getBankAppDescriptor(wallet)
  assert.equal(descriptor.sourceApp, 'google_wallet')
  assert.equal(descriptor.sourceLabel, 'Google Wallet')
  assert.equal(descriptor.createsAccount, false)
  assert.deepEqual(
    buildBankAccountProvisioningPlan({ apps: [wallet], accounts: [] }),
    [],
  )
  assert.equal(
    bankSourceKeyForPackage('com.google.android.apps.walletnfcrel'),
    'google_wallet',
  )
})
