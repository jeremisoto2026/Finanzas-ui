import {
  accountBalanceNeedsUpdate,
  parseAccountBalance,
} from './account-balance-input.js'

// Google Wallet no es una cuenta: solo avisa de pagos con tarjetas de otros
// bancos. Se puede autorizar, pero nunca crea cuenta ni pide saldo; la cuenta
// se propone con el banco que nombra cada aviso.
export const GOOGLE_WALLET_PACKAGE = 'com.google.android.apps.walletnfcrel'

const KNOWN_BANK_APPS = Object.freeze({
  [GOOGLE_WALLET_PACKAGE]: {
    sourceApp: 'google_wallet',
    name: 'Google Wallet',
    type: 'Avisos de pago',
    accountType: null,
    createsAccount: false,
  },
  'com.bbva.bbvacontigo': {
    sourceApp: 'bbva',
    name: 'BBVA',
    type: 'Banco',
    accountType: 'bank',
  },
  'com.revolut.revolut': {
    sourceApp: 'revolut',
    name: 'Revolut',
    type: 'Banco y pagos',
    accountType: 'bank',
  },
  'es.lacaixa.mobile.android.newwapicon': {
    name: 'CaixaBank',
    type: 'Banco',
    accountType: 'bank',
  },
  'com.santander.app': {
    name: 'Santander',
    type: 'Banco',
    accountType: 'bank',
  },
  'com.bankinter.launcher': {
    name: 'Bankinter',
    type: 'Banco',
    accountType: 'bank',
  },
  'es.ingdirect.android': { name: 'ING', type: 'Banco', accountType: 'bank' },
  'de.number26.android': { name: 'N26', type: 'Banco', accountType: 'bank' },
  'com.paypal.android.p2pmobile': {
    name: 'PayPal',
    type: 'Pagos',
    accountType: 'digital_wallet',
  },
  'com.transferwise.android': {
    name: 'Wise',
    type: 'Pagos',
    accountType: 'digital_wallet',
  },
})

const normalize = (value) =>
  String(value || '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es-ES')

export function getBankAppDescriptor(app) {
  const packageName = String(app?.packageName || '')
    .trim()
    .toLowerCase()
  if (!packageName) return null

  const known = KNOWN_BANK_APPS[packageName]
  if (known) {
    return {
      packageName,
      sourceApp: known.sourceApp || `android:${packageName}`,
      sourceLabel: known.name,
      type: known.type,
      accountType: known.accountType,
      createsAccount: known.createsAccount !== false,
    }
  }

  const label = String(app?.label || '').trim()
  const financialLabel =
    /\b(banco|banca|bank|banking|caja|caixabank|santander|sabadell|bankinter|bbva|revolut|ing|openbank|n26|wise|bunq|abanca|unicaja|ibercaja|kutxabank|cajamar|imagin|evo|myinvestor|pibank|paypal|trade republic)\b/i.test(
      label,
    )
  if (!financialLabel && !app?.manuallyAuthorized) return null

  const resolvedLabel = label || packageName.split('.').slice(-2).join('.')
  const isWallet = /paypal|wise|wallet|monedero|pagos/i.test(resolvedLabel)
  return {
    packageName,
    sourceApp: `android:${packageName}`,
    sourceLabel: resolvedLabel,
    type: isWallet ? 'Pagos' : 'Banco',
    accountType: isWallet ? 'digital_wallet' : 'bank',
    createsAccount: true,
  }
}

function accountForMapping(accounts, mappings, sourceApp) {
  const mapping = mappings.find(
    (item) => item.source_app === sourceApp && item.account_id,
  )
  return mapping
    ? accounts.find((account) => account.id === mapping.account_id) || null
    : null
}

function uniqueAccountMatch(accounts, field, label, assignedIds) {
  const target = normalize(label)
  if (!target) return null
  const matches = accounts.filter(
    (account) =>
      !assignedIds.has(account.id) && normalize(account[field]) === target,
  )
  return matches.length === 1 ? matches[0] : null
}

export function buildBankAccountProvisioningPlan({
  apps = [],
  accounts = [],
  mappings = [],
} = {}) {
  const assignedIds = new Set()
  return apps
    .map((app) => {
      const descriptor = getBankAppDescriptor(app)
      if (!descriptor || !descriptor.createsAccount) return null

      const mappedAccount = accountForMapping(
        accounts,
        mappings,
        descriptor.sourceApp,
      )
      if (mappedAccount) {
        assignedIds.add(mappedAccount.id)
        return {
          ...descriptor,
          account: mappedAccount,
          match: 'existing-mapping',
        }
      }

      const namedAccount = uniqueAccountMatch(
        accounts,
        'name',
        descriptor.sourceLabel,
        assignedIds,
      )
      if (namedAccount) {
        assignedIds.add(namedAccount.id)
        return { ...descriptor, account: namedAccount, match: 'account-name' }
      }

      const institutionAccount = uniqueAccountMatch(
        accounts,
        'institution',
        descriptor.sourceLabel,
        assignedIds,
      )
      if (institutionAccount) {
        assignedIds.add(institutionAccount.id)
        return {
          ...descriptor,
          account: institutionAccount,
          match: 'institution',
        }
      }

      return { ...descriptor, account: null, match: 'create' }
    })
    .filter(Boolean)
}

export function bankSourceKeyForPackage(packageName) {
  const pkg = String(packageName || '')
    .trim()
    .toLowerCase()
  if (pkg === 'com.bbva.bbvacontigo') return 'bbva'
  if (pkg === 'com.revolut.revolut') return 'revolut'
  if (pkg === GOOGLE_WALLET_PACKAGE) return 'google_wallet'
  return pkg ? `android:${pkg}` : ''
}

function todayInSpain(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

async function accountsApiRequest(
  method = 'GET',
  body = null,
  request = fetch,
) {
  const response = await request('/api/cuentas', {
    method,
    cache: 'no-store',
    headers: body == null ? {} : { 'Content-Type': 'application/json' },
    ...(body == null ? {} : { body: JSON.stringify(body) }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      result?.error ||
        'No se pudo consultar o actualizar el saldo de la cuenta.',
    )
  }
  return result
}

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100
}

/**
 * Builds or reuses each selected bank account and applies the balance the user
 * confirmed in the setup screen. Existing-account changes go through the
 * account balance endpoint, which adjusts only the opening baseline by the
 * posted ledger net; it does not insert, edit or delete historical movements.
 */
export async function provisionBankAppAccounts({
  supabase,
  userId,
  apps = [],
  authorizedPackages = [],
  previousAuthorizedPackages = [],
  balanceInputsByPackage = {},
  apiRequest = fetch,
  now = new Date(),
} = {}) {
  if (!supabase || !userId)
    throw new Error('No se pudo identificar tu sesión financiera.')

  const selectedApps = [
    ...new Map(
      apps
        .map((app) => [
          String(app?.packageName || '')
            .trim()
            .toLowerCase(),
          app,
        ])
        .filter(([packageName]) => packageName),
    ).values(),
  ]

  const [accountsResult, mappingsResult, balanceSnapshot] = await Promise.all([
    supabase
      .from('accounts')
      .select(
        'id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active',
      )
      .eq('user_id', userId),
    supabase
      .from('account_notification_sources')
      .select('id, source_app, source_label, account_id, is_active')
      .eq('user_id', userId),
    accountsApiRequest('GET', null, apiRequest),
  ])
  if (accountsResult.error) throw accountsResult.error
  if (mappingsResult.error) throw mappingsResult.error
  if (!Array.isArray(balanceSnapshot))
    throw new Error('La respuesta de saldos de cuentas no es válida.')

  const currentBalances = new Map(
    balanceSnapshot.map((account) => [account.id, account]),
  )
  const accounts = (accountsResult.data || []).map((account) => ({
    ...account,
    balance:
      currentBalances.get(account.id)?.balance ??
      Number(account.opening_balance || 0),
    isActive: account.is_active !== false,
  }))
  const mappings = mappingsResult.data || []
  const plan = buildBankAccountProvisioningPlan({
    apps: selectedApps,
    accounts,
    mappings,
  })

  // Validate every visible amount before modifying any account or authorization.
  const resolvedBalances = new Map()
  for (const entry of plan) {
    const rawBalance =
      balanceInputsByPackage[entry.packageName] ??
      (entry.account ? entry.account.balance : 0)
    const desiredBalance = parseAccountBalance(rawBalance)
    if (desiredBalance == null) {
      throw new Error(`Introduce un saldo válido para ${entry.sourceLabel}.`)
    }
    resolvedBalances.set(entry.packageName, money(desiredBalance))
  }

  const result = {
    created: [],
    reused: [],
    linked: [],
    balanceUpdated: [],
    deactivated: [],
  }

  for (const entry of plan) {
    const desiredBalance = resolvedBalances.get(entry.packageName)
    let account = entry.account

    if (account) {
      const current = currentBalances.get(account.id)
      if (!current)
        throw new Error(
          `No se pudo leer el saldo actual de ${entry.sourceLabel}.`,
        )

      const balanceChanged = accountBalanceNeedsUpdate(
        current.balance,
        desiredBalance,
      )
      const needsReactivation = account.is_active === false
      if (balanceChanged || needsReactivation) {
        const updated = await accountsApiRequest(
          'PATCH',
          {
            accountId: account.id,
            ...(balanceChanged ? { balance: desiredBalance } : {}),
            ...(needsReactivation ? { isActive: true } : {}),
          },
          apiRequest,
        )
        account = updated
        if (balanceChanged) {
          result.balanceUpdated.push({
            sourceLabel: entry.sourceLabel,
            accountName: updated.name,
            previousBalance: current.balance,
            balance: desiredBalance,
          })
        }
      } else {
        account = current
      }
      result.reused.push({ sourceLabel: entry.sourceLabel, account })
    } else {
      const payload = {
        name: entry.sourceLabel,
        institution: entry.sourceLabel,
        accountType: entry.accountType,
        currencyCode: 'EUR',
        openingBalance: desiredBalance,
        openingBalanceDate: todayInSpain(now),
      }
      account = await accountsApiRequest('POST', payload, apiRequest)
      result.created.push({
        sourceLabel: entry.sourceLabel,
        account,
        openingBalance: desiredBalance,
      })
    }

    const { data: mapping, error: mappingError } = await supabase
      .from('account_notification_sources')
      .upsert(
        {
          user_id: userId,
          source_app: entry.sourceApp,
          source_label: entry.sourceLabel,
          account_id: account.id,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,source_app' },
      )
      .select('id, source_app, source_label, account_id, is_active')
      .single()
    if (mappingError) throw mappingError
    result.linked.push(mapping)
  }

  const selectedSources = new Set(
    authorizedPackages.map(bankSourceKeyForPackage).filter(Boolean),
  )
  const removedSources = [
    ...new Set(
      previousAuthorizedPackages
        .map(bankSourceKeyForPackage)
        .filter((sourceApp) => sourceApp && !selectedSources.has(sourceApp)),
    ),
  ]

  if (removedSources.length > 0) {
    const { error } = await supabase
      .from('account_notification_sources')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .in('source_app', removedSources)
      .eq('is_active', true)
    if (error) throw error
    result.deactivated = removedSources
  }

  return result
}
