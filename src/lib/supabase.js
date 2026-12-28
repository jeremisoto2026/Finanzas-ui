import { Capacitor } from '@capacitor/core'
import { createClient } from '@supabase/supabase-js'
import { getReadOnlyFinanceResource } from '@/lib/native-dashboard-api'
import { resolveSupabaseClientConfig } from '@/lib/supabase-config'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { fetchAllSupabaseRows } from '@/lib/supabase-pagination'
import { loadPortfolio } from '@/lib/portfolio'
import {
  MERCHANT_RESOURCES,
  handleMerchantResourceRequest,
} from '@/lib/merchant-resources'

const { url: supabaseUrl, publishableKey: supabasePublishableKey } =
  resolveSupabaseClientConfig(import.meta.env)

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    autoRefreshToken: true,
    detectSessionInUrl: true,
    persistSession: true,
  },
})

let dashboardSnapshotPromise = null
let dashboardSnapshotExpiresAt = 0

async function getAndroidDashboardSnapshot() {
  if (dashboardSnapshotPromise && Date.now() < dashboardSnapshotExpiresAt) {
    return dashboardSnapshotPromise
  }

  dashboardSnapshotExpiresAt = Date.now() + 10_000
  dashboardSnapshotPromise = supabase.functions
    .invoke('finance-dashboard-read', { body: {} })
    .then(({ data, error }) => {
      if (error) throw error
      if (!data || typeof data !== 'object') {
        throw new Error('El servicio financiero devolvió una respuesta vacía.')
      }
      return data
    })
    .catch((error) => {
      dashboardSnapshotPromise = null
      dashboardSnapshotExpiresAt = 0
      throw error
    })

  return dashboardSnapshotPromise
}

async function getAndroidAccounts() {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData?.user) {
    throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
  }

  const userId = authData.user.id
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  // Read account choices directly with the signed-in user's JWT and RLS.
  // The manual expense/income forms must never depend on a dashboard cache
  // that may omit accounts in a given Preview build.
  const [accounts, transactions] = await Promise.all([
    fetchAllSupabaseRows(() =>
      supabase
        .from('accounts')
        .select(
          'id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active',
        )
        .eq('user_id', userId)
        .order('name', { ascending: true })
        .order('id', { ascending: true }),
    ),
    fetchAllSupabaseRows(() =>
      supabase
        .from('transactions')
        .select('account_id, occurred_on, kind, amount')
        .eq('user_id', userId)
        .eq('status', 'posted')
        .lte('occurred_on', today)
        .order('occurred_on', { ascending: false })
        .order('id', { ascending: true }),
    ),
  ])

  const transactionsByAccount = new Map()
  for (const transaction of transactions) {
    if (!transactionsByAccount.has(transaction.account_id)) {
      transactionsByAccount.set(transaction.account_id, [])
    }
    transactionsByAccount.get(transaction.account_id).push(transaction)
  }

  return accounts.map((account) => {
    const openingDate = account.opening_balance_date || '0001-01-01'
    const ledger = (transactionsByAccount.get(account.id) || []).filter(
      (transaction) =>
        transaction.occurred_on >= openingDate &&
        transaction.occurred_on <= today,
    )
    let balance = Number(account.opening_balance || 0)

    for (const transaction of ledger) {
      const amount = Number(transaction.amount || 0)
      if (transaction.kind === 'income' || transaction.kind === 'transfer_in')
        balance += amount
      if (transaction.kind === 'expense' || transaction.kind === 'transfer_out')
        balance -= amount
    }

    return {
      id: account.id,
      name: account.name,
      institution: account.institution || '',
      accountType: account.account_type || 'bank',
      currencyCode: String(account.currency_code || 'EUR').trim(),
      balance: Math.round((balance + Number.EPSILON) * 100) / 100,
      openingBalance:
        Math.round(
          (Number(account.opening_balance || 0) + Number.EPSILON) * 100,
        ) / 100,
      openingBalanceDate: account.opening_balance_date || null,
      lastMovementOn: ledger[0]?.occurred_on || null,
      isActive: account.is_active !== false,
    }
  })
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

const DEFAULT_ANDROID_EXPENSE_CATEGORIES = [
  'Alimentación',
  'Vivienda',
  'Transporte',
  'Salud',
  'Ocio',
  'Suscripciones',
  'Servicios',
  'Ropa',
  'Educación',
  'Familia',
  'Otros',
]

const ANDROID_MANAGEMENT_WRITE_PATHS = new Set([
  '/api/gastos',
  '/api/ingresos',
  '/api/cuentas',
  '/api/presupuestos',
  '/api/pagos-fijos',
  '/api/compras-cuotas',
  '/api/compromisos',
  '/api/deudas',
  '/api/patrimonio',
])

async function forwardManagementWrite(parsedUrl, method, init, sourceRequest) {
  let bodyValue = init?.body
  if (bodyValue == null && sourceRequest)
    bodyValue = await sourceRequest.clone().text()
  let body
  try {
    body =
      typeof bodyValue === 'string'
        ? JSON.parse(bodyValue || '{}')
        : bodyValue || {}
    body = { ...Object.fromEntries(parsedUrl.searchParams.entries()), ...body }
  } catch {
    return jsonResponse(
      { error: 'No se pudo leer el formulario. Vuelve a intentarlo.' },
      400,
    )
  }

  try {
    const { data: authData, error: authError } =
      await supabase.auth.getSession()
    const accessToken = authData?.session?.access_token
    if (authError || !accessToken)
      return jsonResponse(
        { error: 'Tu sesión ha caducado. Inicia sesión de nuevo.' },
        401,
      )
    const response = await fetch(
      supabaseUrl + '/functions/v1/finance-management-write',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + accessToken,
          apikey: supabasePublishableKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path: parsedUrl.pathname, method, body }),
      },
    )
    const responseBody = await response.text()
    if (response.ok) {
      dashboardSnapshotPromise = null
      dashboardSnapshotExpiresAt = 0
    }
    return new Response(responseBody || '{}', {
      status: response.status,
      headers: {
        'Content-Type':
          response.headers.get('Content-Type') ||
          'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('No se pudo completar la operación financiera:', error)
    return jsonResponse(
      {
        error:
          error?.message ||
          'No se pudo conectar con el servicio financiero seguro.',
      },
      502,
    )
  }
}

// On Android, use the authenticated Supabase Edge Function rather than
// calling Vercel's protected Preview deployment from the WebView.
// Android reads use authenticated read models; every management write is forwarded to the shared Edge Function.
async function handleAndroidReservations() {
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData?.user)
      return jsonResponse(
        { error: 'Tu sesión ha caducado. Inicia sesión de nuevo.' },
        401,
      )
    const userId = authData.user.id
    const [rows, accounts] = await Promise.all([
      fetchAllSupabaseRows(() =>
        supabase
          .from('reservations')
          .select(
            'id, account_id, name, amount, status, reserved_on, notes, goal_amount, goal_date',
          )
          .eq('user_id', userId)
          .order('reserved_on', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: true }),
      ),
      fetchAllSupabaseRows(() =>
        supabase
          .from('accounts')
          .select('id, name, currency_code, is_active')
          .eq('user_id', userId)
          .order('id', { ascending: true }),
      ),
    ])
    const accountMap = new Map(accounts.map((account) => [account.id, account]))
    return jsonResponse(
      rows.map((row) => {
        const account = accountMap.get(row.account_id)
        return {
          id: row.id,
          accountId: row.account_id,
          accountName: account?.name || 'Cuenta no disponible',
          currencyCode: String(account?.currency_code || 'EUR').trim(),
          accountIsActive: account?.is_active !== false,
          name: row.name,
          amount: Number(row.amount || 0),
          status: row.status,
          reservedOn: row.reserved_on,
          notes: row.notes || '',
          goalAmount: row.goal_amount == null ? null : Number(row.goal_amount),
          goalDate: row.goal_date || null,
        }
      }),
    )
  } catch (error) {
    console.error('No se pudieron cargar las reservas en Android:', error)
    return jsonResponse(
      { error: error?.message || 'No se pudieron cargar las reservas.' },
      502,
    )
  }
}

async function handleAndroidPortfolio() {
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData?.user)
      return jsonResponse(
        { error: 'Tu sesión ha caducado. Inicia sesión de nuevo.' },
        401,
      )
    return jsonResponse(await loadPortfolio(supabase, authData.user.id))
  } catch (error) {
    console.error('No se pudo cargar el patrimonio en Android:', error)
    return jsonResponse(
      { error: error?.message || 'No se pudo cargar tu patrimonio.' },
      502,
    )
  }
}

async function handleAndroidTransfers() {
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData?.user)
      return jsonResponse(
        { error: 'Tu sesión ha caducado. Inicia sesión de nuevo.' },
        401,
      )
    const userId = authData.user.id
    const [transfers, accounts, entries] = await Promise.all([
      fetchAllSupabaseRows(() =>
        supabase
          .from('transfers')
          .select(
            'id, from_account_id, to_account_id, amount, occurred_on, description, created_at',
          )
          .eq('user_id', userId)
          .order('occurred_on', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: true }),
      ),
      fetchAllSupabaseRows(() =>
        supabase
          .from('accounts')
          .select('id, name, currency_code')
          .eq('user_id', userId)
          .order('id', { ascending: true }),
      ),
      fetchAllSupabaseRows(() =>
        supabase
          .from('transactions')
          .select('transfer_id, status')
          .eq('user_id', userId)
          .not('transfer_id', 'is', null)
          .order('id', { ascending: true }),
      ),
    ])
    const accountMap = new Map(accounts.map((account) => [account.id, account]))
    const statusMap = new Map()
    for (const row of entries) {
      const list = statusMap.get(row.transfer_id) || []
      list.push(row.status)
      statusMap.set(row.transfer_id, list)
    }
    return jsonResponse(
      transfers.map((row) => ({
        id: row.id,
        fromAccountId: row.from_account_id,
        toAccountId: row.to_account_id,
        fromAccount:
          accountMap.get(row.from_account_id)?.name || 'Cuenta no disponible',
        toAccount:
          accountMap.get(row.to_account_id)?.name || 'Cuenta no disponible',
        currencyCode: String(
          accountMap.get(row.from_account_id)?.currency_code || 'EUR',
        ).trim(),
        amount: Number(row.amount),
        date: row.occurred_on,
        description: row.description || '',
        status:
          (statusMap.get(row.id) || []).length === 2 &&
          (statusMap.get(row.id) || []).every((value) => value === 'void')
            ? 'cancelled'
            : 'posted',
      })),
    )
  } catch (error) {
    console.error('No se pudieron cargar las transferencias en Android:', error)
    return jsonResponse(
      { error: error?.message || 'No se pudieron cargar las transferencias.' },
      502,
    )
  }
}

// Merchant rules, merchant lookup and the notification inbox are not ledger writes: they must
// never be forwarded to finance-management-write (task 7.5).
export function merchantResourceOf(parsedUrl) {
  if (parsedUrl.pathname !== '/api/gastos') return null
  const resource = parsedUrl.searchParams.get('resource')
  return MERCHANT_RESOURCES.includes(resource) ? resource : null
}

async function handleAndroidMerchantResource(
  resource,
  parsedUrl,
  method,
  init,
  sourceRequest,
) {
  let body = {}
  if (method !== 'GET') {
    let bodyValue = init?.body
    if (bodyValue == null && sourceRequest)
      bodyValue = await sourceRequest.clone().text()
    try {
      body =
        typeof bodyValue === 'string'
          ? JSON.parse(bodyValue || '{}')
          : bodyValue || {}
    } catch {
      return jsonResponse(
        { error: 'No se pudo leer el formulario. Vuelve a intentarlo.' },
        400,
      )
    }
  }
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData?.user)
      return jsonResponse(
        { error: 'Tu sesión ha caducado. Inicia sesión de nuevo.' },
        401,
      )
    const result = await handleMerchantResourceRequest({
      resource,
      method,
      body,
      supabase,
      userId: authData.user.id,
    })
    return new Response(JSON.stringify(result.body ?? {}), {
      status: result.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...(result.headers || {}),
      },
    })
  } catch (error) {
    console.error(
      'No se pudo completar la operación de comercios en Android:',
      error?.message || error,
    )
    return jsonResponse(
      { error: error?.message || 'No se pudo completar la operación.' },
      error?.statusCode || 502,
    )
  }
}

async function fetchAndroidApi(parsedUrl, method, input, init, sourceRequest) {
  const merchantResource = merchantResourceOf(parsedUrl)
  if (merchantResource)
    return handleAndroidMerchantResource(
      merchantResource,
      parsedUrl,
      method,
      init,
      sourceRequest,
    )

  if (
    parsedUrl.pathname === '/api/cuentas' &&
    parsedUrl.searchParams.get('resource') === 'transfers'
  ) {
    if (['POST', 'DELETE'].includes(method))
      return forwardManagementWrite(parsedUrl, method, init, sourceRequest)
    if (method === 'GET') return handleAndroidTransfers()
    return jsonResponse({ error: 'Método no permitido.' }, 405)
  }

  if (
    ANDROID_MANAGEMENT_WRITE_PATHS.has(parsedUrl.pathname) &&
    !(
      parsedUrl.pathname === '/api/compromisos' &&
      parsedUrl.searchParams.get('resource') === 'reservations'
    ) &&
    ['POST', 'PATCH', 'DELETE'].includes(method)
  ) {
    return forwardManagementWrite(parsedUrl, method, init, sourceRequest)
  }

  if (
    parsedUrl.pathname === '/api/compromisos' &&
    parsedUrl.searchParams.get('resource') === 'reservations'
  ) {
    if (['POST', 'PATCH', 'DELETE'].includes(method))
      return forwardManagementWrite(parsedUrl, method, init, sourceRequest)
    if (method === 'GET') return handleAndroidReservations()
    return jsonResponse({ error: 'Método no permitido.' }, 405)
  }

  if (parsedUrl.pathname === '/api/patrimonio' && method === 'GET')
    return handleAndroidPortfolio()

  if (method === 'GET') {
    // The expense and income forms request category names separately from the
    // dashboard snapshot. Read them directly with the user's JWT and RLS on Android.
    if (
      (parsedUrl.pathname === '/api/gastos' ||
        parsedUrl.pathname === '/api/ingresos') &&
      parsedUrl.searchParams.get('resource') === 'categories'
    ) {
      const isIncome = parsedUrl.pathname === '/api/ingresos'
      try {
        const data = await fetchAllSupabaseRows(() =>
          supabase
            .from('categories')
            .select('name')
            .eq('is_active', true)
            .in('direction', [isIncome ? 'income' : 'expense', 'both'])
            .order('name', { ascending: true })
            .order('id', { ascending: true }),
        )

        const seen = new Set()
        const categories = []
        for (const value of [
          ...(isIncome
            ? DEFAULT_INCOME_CATEGORIES
            : DEFAULT_ANDROID_EXPENSE_CATEGORIES),
          ...data.map((row) => row.name),
        ]) {
          const name = String(value || '')
            .trim()
            .replace(/\s+/g, ' ')
          const key = name.normalize('NFKC').toLocaleLowerCase('es-ES')
          if (!name || seen.has(key)) continue
          seen.add(key)
          categories.push(name)
        }
        return jsonResponse(
          categories.sort((a, b) =>
            a.localeCompare(b, 'es', { sensitivity: 'base' }),
          ),
        )
      } catch (error) {
        console.error('No se pudieron cargar las categorías en Android:', error)
        return jsonResponse(
          { error: error?.message || 'No se pudieron cargar las categorías.' },
          502,
        )
      }
    }

    if (parsedUrl.pathname === '/api/cuentas') {
      try {
        return jsonResponse(await getAndroidAccounts())
      } catch (error) {
        console.error('No se pudieron cargar las cuentas en Android:', error)
        return jsonResponse(
          {
            error: error?.message || 'No se pudieron cargar tus cuentas.',
          },
          502,
        )
      }
    }

    const resource = getReadOnlyFinanceResource(
      parsedUrl.pathname,
      parsedUrl.search,
    )
    if (!resource) {
      return jsonResponse(
        {
          error:
            'Este apartado todavía no está habilitado en el modo de consulta de la APK.',
        },
        404,
      )
    }

    try {
      const snapshot = await getAndroidDashboardSnapshot()
      if (!Object.prototype.hasOwnProperty.call(snapshot, resource)) {
        return jsonResponse(
          {
            error: 'El resumen solicitado no está disponible en esta versión.',
          },
          404,
        )
      }
      return jsonResponse(snapshot[resource])
    } catch (error) {
      console.error(
        'No se pudo consultar el resumen financiero Android:',
        error,
      )
      return jsonResponse(
        {
          error:
            error?.message ||
            'No se pudo conectar con el servicio financiero seguro.',
        },
        502,
      )
    }
  }

  return jsonResponse(
    { error: 'Esta operación no está habilitada en Finanzas Mobile.' },
    405,
  )
}

/**
 * Explicit authenticated API transport. Call this for /api/* requests instead
 * of replacing window.fetch globally. Web requests retain the same-origin
 * Vercel API; Android requests use the authenticated native/Edge adapters.
 */
export async function apiFetch(input, init = {}) {
  if (typeof window === 'undefined') return fetch(input, init)

  const requestUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input?.url

  if (typeof requestUrl !== 'string') return fetch(input, init)

  let parsedUrl
  try {
    parsedUrl = new URL(requestUrl, window.location.origin)
  } catch {
    return fetch(input, init)
  }

  const isSameOriginApi =
    parsedUrl.origin === window.location.origin &&
    (parsedUrl.pathname === '/api' || parsedUrl.pathname.startsWith('/api/'))

  if (!isSameOriginApi) return fetch(input, init)

  const sourceRequest =
    typeof Request !== 'undefined' && input instanceof Request ? input : null
  const method = String(
    init.method || sourceRequest?.method || 'GET',
  ).toUpperCase()

  if (Capacitor.getPlatform() === 'android') {
    return fetchAndroidApi(parsedUrl, method, input, init, sourceRequest)
  }

  // On the web, merchant resources stay on the Vercel API (server/merchant-capture.js).
  if (
    ANDROID_MANAGEMENT_WRITE_PATHS.has(parsedUrl.pathname) &&
    !merchantResourceOf(parsedUrl) &&
    !(
      parsedUrl.pathname === '/api/compromisos' &&
      parsedUrl.searchParams.get('resource') === 'reservations'
    ) &&
    ['POST', 'PATCH', 'DELETE'].includes(method)
  ) {
    return forwardManagementWrite(parsedUrl, method, init, sourceRequest)
  }

  const headers = new Headers(init.headers || sourceRequest?.headers)
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (session?.access_token)
    headers.set('Authorization', `Bearer ${session.access_token}`)

  if (sourceRequest) {
    return fetch(new Request(requestUrl, { ...init, headers }))
  }
  return fetch(input, { ...init, headers })
}
