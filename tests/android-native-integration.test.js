import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createSourceReader } from './helpers/source-text.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = createSourceReader(root)

// La pantalla de capturas reparte su lógica entre la página y sus hooks.
const readCaptureScreen = () =>
  [
    'src/pages/CapturasAutomaticas.jsx',
    'src/hooks/capturas/useCaptureInbox.js',
    'src/hooks/capturas/usePurchaseReview.js',
    'src/hooks/capturas/useIncomeReview.js',
  ]
    .map((path) => read(path))
    .join(' ')

test('Android Gradle project links the native LocalNotifications module', () => {
  const settings = read('android/settings.gradle.kts')
  const appGradle = read('android/app/build.gradle.kts')
  const packageJson = JSON.parse(read('package.json'))

  assert.equal(packageJson.dependencies['@capacitor/local-notifications'], '9.0.0')
  assert.match(settings, /include\(\s*":capacitor-local-notifications"\s*\)/)
  assert.match(settings, /capacitor-local-notifications.*node_modules\/@capacitor\/local-notifications\/android/)
  assert.match(appGradle, /implementation\(project\(":capacitor-local-notifications"\)\)/)
})

test('Android manifest requests the runtime notification permission', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/)
})

test('Capacitor injects CSS edge-to-edge insets and viewport fit', () => {
  const config = JSON.parse(read('capacitor.config.json'))
  const mainActivity = read('android/app/src/main/java/com/finanzas/companion/MainActivity.kt')
  const styles = read('src/styles/globals.css')

  assert.equal(config.plugins.SystemBars.insetsHandling, 'css')
  assert.equal(config.plugins.SystemBars.initialViewportFitValueHint, 'cover')
  assert.match(mainActivity, /WindowCompat\.setDecorFitsSystemWindows\(window, false\)/)
  assert.match(styles, /--safe-area-inset-top/)
  assert.match(styles, /--safe-area-inset-bottom/)
  assert.match(styles, /env\(safe-area-inset-top, 0px\)/)
  assert.match(styles, /env\(safe-area-inset-bottom, 0px\)/)
})

test('Android landing page respects status-bar and gesture-navigation safe areas', () => {
  const landing = read('src/components/auth/LandingPage.jsx')
  const styles = read('src/styles/globals.css')

  assert.match(landing, /className="landing-page relative/)
  assert.match(landing, /className="landing-header sticky top-0/)
  assert.match(landing, /className="landing-footer border-t/)
  assert.match(styles, /\.landing-header\s*\{[^}]*padding-top:\s*var\(--finance-safe-area-top\)/s)
  assert.match(styles, /\.landing-footer\s*\{[^}]*padding-bottom:\s*var\(--finance-safe-area-bottom\)/s)
  assert.match(styles, /\.landing-page\s*\{[^}]*overflow-x:\s*clip/s)
})

test('Manual expense forms require an account and validate ownership through the API', () => {
  const page = read('src/components/gastos/TablaGastos.jsx')
  const form = read('src/components/gastos/ExpenseFormDialog.jsx')
  const api = read('api/gastos.js')

  assert.match(page, /cuentaId:\s*''/)
  assert.match(form, /¿De qué cuenta salió el dinero\?/)
  assert.match(form, /<AccountMethodPicker kind="expense" accounts=\{cuentasUsuario\} accountId=\{nuevoGasto\.cuentaId\}/)
  assert.match(page, /const cuentaSeleccionada = cuentasUsuario\.find/)
  assert.match(page, /!nuevoGasto\.cuentaId \|\| \(!editingGastoId && \(!cuentaSeleccionada \|\| cuentaSeleccionada\.isActive === false\)\)\)/)
  assert.match(api, /findOwnedAccountId\(supabase, user\.id, validateText\(body\.cuentaId/)
})

test('Manual income forms require the account where the money was received', () => {
  const page = read('src/components/ingresos/TablaIngresos.jsx')
  const form = read('src/components/ingresos/IncomeFormDialog.jsx')
  const api = read('api/ingresos.js')

  assert.match(page, /cuentaId:\s*''/)
  assert.match(form, /¿En qué cuenta recibiste el ingreso\?/)
  assert.match(form, /<AccountMethodPicker kind="income" accounts=\{cuentasUsuario\} accountId=\{nuevoIngreso\.cuentaId\}/)
  assert.match(page, /const cuentaSeleccionada = cuentasUsuario\.find/)
  assert.match(page, /!editingIngresoId && cuentaSeleccionada\.isActive === false/)
  assert.match(api, /findOwnedAccountId\(supabase, user\.id, validateText\(body\.cuentaId/)
})

test('Android loads account options directly with the authenticated RLS session', () => {
  const api = read('src/lib/supabase.js')

  assert.match(api, /async function getAndroidAccounts\(\)/)
  assert.match(api, /supabase\.from\('accounts'\)/)
  assert.match(api, /\.eq\('user_id', userId\)/)
  assert.match(api, /parsedUrl\.pathname === '\/api\/cuentas'/)
  assert.match(api, /return jsonResponse\(await getAndroidAccounts\(\)\)/)
})
test('Automatic capture accepts bank alerts and Google Wallet only after explicit authorization', () => {
  const sync = read('supabase/functions/notification-capture-sync/index.ts')
  const review = readCaptureScreen()
  const reviewUi = read('src/components/notifications/PendingMovementsReview.jsx')
  const migration = read('supabase/migrations/20261119120000_add_account_notification_bindings.sql')
  const removal = read('supabase/migrations/20261119143000_remove_card_suffix_notification_mappings.sql')
  const universal = read('supabase/migrations/20261119190000_universal_bank_notification_sources.sql')
  const plugin = read('android/app/src/main/java/com/finanzas/companion/LocalCapturesPlugin.kt')
  const foregroundSync = read('src/lib/native-captures.js')
  const parser = read('android/app/src/main/java/com/finanzas/companion/NotificationParser.kt')
  const captureService = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const authorizationStore = read('android/app/src/main/java/com/finanzas/companion/BankAppAuthorizationStore.kt')
  const authorizationPlugin = read('android/app/src/main/java/com/finanzas/companion/BankAppAuthorizationPlugin.kt')

  assert.match(sync, /function resolveMappedAccount/)
  assert.match(sync, /account_notification_sources/)
  assert.ok(sync.includes('const activeMappings = mappings.filter((mapping) => mapping.is_active)'))
  assert.ok(sync.includes('const bankSources = capture.sources.filter((source) => !source.isWallet)'))
  assert.match(sync, /source\.sourceApp/)
  assert.match(sync, /android:/)
  assert.ok(sync.includes('if (bankSources.length > 1 || walletSources.length > 1)'))
  assert.ok(sync.includes('Una captura debe proceder de una única aplicación bancaria autorizada.'))
  // Wallet-only notices go to the issuer's account, never to another bank's link.
  assert.ok(sync.includes('walletIssuerMatches(issuer, item.name)'))
  assert.match(sync, /A named issuer that matches no single account must never fall back/)
  assert.match(sync, /source_label: source\.label/)
  assert.match(sync, /exactMatches\.length === 1/)
  assert.match(sync, /normalizeText\(String\(item\.institution \|\| ""\)\) === sourceLabel/)
  assert.match(plugin, /sourceDetails/)
  // 7.11: the foreground sync sends the native-built payload (same sources as the worker).
  assert.match(foregroundSync, /LocalCaptures.getSyncPayload()/)
  assert.match(sync, /pendingReview\+\+/)
  assert.match(sync, /const autoPost = false/)
  assert.doesNotMatch(sync, /\.update\(\{ description: capture\.merchant \}\)/)
  assert.doesNotMatch(sync, /capture\.isPaired\s*&&/)
  assert.doesNotMatch(sync, /cardLast4|card_last4/)
  assert.doesNotMatch(sync, /accountNameMatchesBank/)
  assert.match(parser, /GOOGLE_WALLET_PACKAGE/)
  assert.match(parser, /"GOOGLE_WALLET", "google_wallet" -> GOOGLE_WALLET/)
  assert.match(parser, /GOOGLE_WALLET\.packageName -> return GOOGLE_WALLET/)
  assert.match(parser, /walletCardSuffix/)
  // Wallet is read only when the user authorizes it, like any bank app.
  assert.match(captureService, /authorizedPackages\(\)\.contains\(sbn\.packageName\)/)
  assert.doesNotMatch(authorizationStore, /GOOGLE_WALLET_PACKAGE/)
  assert.doesNotMatch(authorizationPlugin, /GOOGLE_WALLET_PACKAGE/)
  const settings = read('src/pages/Ajustes.jsx')
  const automation = read('src/pages/Automatizaciones.jsx')
  assert.match(settings, /CapturasAutomaticas mode="settings"/)
  assert.doesNotMatch(automation, /CapturasAutomaticas mode="settings"/)
  const setup = read('src/components/BankAppAuthorizationSetup.jsx')
  const provisioning = read('src/lib/bank-account-provisioning.js')
  assert.match(review, /BankAppAuthorizationSetup/)
  assert.doesNotMatch(review, /Vincular aplicaciones con tus cuentas/)
  assert.match(setup, /provisionBankAppAccounts/)
  assert.match(setup, /Saldo de cada cuenta/)
  assert.match(setup, /Saldo actual \(\$\{currencyCode\}\)/)
  assert.match(setup, /Saldo inicial \(\$\{currencyCode\}\)/)
  assert.match(setup, /balanceInputsByPackage: balanceInputs/)
  assert.match(provisioning, /accountsApiRequest\('PATCH'/)
  assert.match(provisioning, /openingBalance: desiredBalance/)
  assert.match(provisioning, /balance: desiredBalance/)
  assert.match(provisioning, /onConflict: 'user_id,source_app'/)
  assert.match(reviewUi, /El texto del aviso solo se envía a Cloudflare cuando has dado consentimiento para IA/)
  assert.match(reviewUi, /sin consentimiento, el texto no se envía/)
  assert.match(review, /account_id: accountId/)
  assert.match(reviewUi, /Importe del ingreso \(€\)/)
  assert.match(review, /parsePositiveIncomeAmount/)
  assert.match(review, /const idempotencyKey = item\.id \|\| item\.eventIds\?\.\[0\]/)
  assert.ok(sync.includes('.eq("idempotency_key", pairKey)'))
  assert.ok(sync.includes('pair_key: pairKey'))
  assert.match(migration, /notification_capture_events_account_owner_fkey/)
  assert.match(removal, /drop column if exists card_last4/i)
  assert.match(removal, /unique \(user_id, source_app\)/i)
  assert.match(universal, /android:%/)
  assert.match(universal, /source_label/)
})
test('Quota editor scrolls into view and edit actions use a pencil icon', () => {
  const page = read('src/pages/Configuracion.jsx')
  const budgets = read('src/components/configuracion/PresupuestosSection.jsx')
  const installments = read('src/components/configuracion/ComprasCuotasSection.jsx')
  const installmentForm = read('src/components/configuracion/CompraCuotasForm.jsx')

  assert.match(page, /useScrollToForm\(mostrarFormCuotas, editingCompraCuotasId\)/)
  assert.match(page, /useScrollToForm\(mostrarFormPresupuesto, editingPresupuestoId\)/)
  assert.match(installmentForm, /ref=\{cuotasFormRef\}/)
  assert.match(budgets, /ref=\{presupuestoFormRef\}/)
  assert.match(read('src/lib/useScrollToForm.js'), /scrollIntoView\(\{/)
  assert.match(installments, /title="Editar plan"[^>]*><Pencil/)
  assert.match(budgets, /title="Editar presupuesto"[\s\S]*?<Pencil/)
})

test('Account balance adjustment updates the opening baseline without inserting a fake movement', () => {
  const page = read('src/components/dashboard/DineroDisponible.jsx')
  const api = read('api/cuentas.js')
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')

  assert.match(page, /method: 'PATCH'/)
  assert.match(page, /accountId: editingAccount\.id, balance/)
  assert.match(api, /includes\(req\.method\)/)
  assert.match(api, /patch\.opening_balance = money\(targetBalance - ledgerNet\)/)
  assert.match(native, /ANDROID_MANAGEMENT_WRITE_PATHS/)
  assert.match(writer, /patch\.opening_balance = Math\.round\(\(targetBalance - net \+ Number\.EPSILON\) \* 100\) \/ 100/)
  assert.doesNotMatch(api, /from\('transactions'\)\.insert/)
})

test('Android expense and income history exposes edit and void actions', () => {
  const expenses = read('src/components/gastos/TablaGastos.jsx')
  const expenseList = read('src/components/gastos/ExpenseList.jsx')
  const expenseForm = read('src/components/gastos/ExpenseFormDialog.jsx')
  const incomes = [
    'src/components/ingresos/TablaIngresos.jsx',
    'src/components/ingresos/IncomePeriodHeader.jsx',
    'src/components/ingresos/IncomeList.jsx',
  ]
    .map((path) => read(path))
    .join(' ')
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')

  assert.doesNotMatch(expenses, /isAndroidApp/)
  assert.doesNotMatch(incomes, /isAndroidApp/)
  assert.doesNotMatch(expenseList, /isAndroidApp/)
  assert.match([expenses, expenseList, expenseForm].join(' '), /Editar gasto/)
  assert.match(incomes, /Editar ingreso/)
  assert.match(native, /ANDROID_MANAGEMENT_WRITE_PATHS/)
  assert.match(writer, /async function transactions/)
  assert.match(writer, /update\(\{ status: "void" \}\)/)
  assert.match(native, /forwardManagementWrite\(parsedUrl, method, init, sourceRequest\)/)
})

test('Web Push VAPID key, subscription, storage, and service worker are wired', () => {
  const settings = read('src/components/NotificationSettings.jsx')
  const setup = read('src/lib/web-push-setup.js')
  const worker = read('public/sw.js')

  assert.match(settings, /import\.meta\.env\.VITE_WEB_PUSH_PUBLIC_KEY/)
  assert.match(settings, /await enableBrowserPush\(user\.id\)/)
  assert.match(setup, /applicationServerKey: decodeVapidKey\(publicKey\)/)
  assert.match(setup, /push_subscriptions/)
  assert.match(settings, /push_subscriptions/)
  assert.match(worker, /self\.addEventListener\('push'/)
  assert.match(worker, /showNotification/)
})

test('Google sign-in keeps the encrypted Android bank-notification session in sync', () => {
  const auth = read('src/contexts/AuthContext.jsx')
  const captureSync = read('src/components/NotificationCaptureSync.jsx')
  const helper = read('src/lib/native-captures.js')
  const plugin = read('android/app/src/main/java/com/finanzas/companion/LocalCapturesPlugin.kt')
  const repository = read('android/app/src/main/java/com/finanzas/companion/SupabaseAuthRepository.kt')
  const worker = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureSyncWorker.kt')
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')

  assert.ok(auth.includes("signInWithIdToken({ provider: 'google', token: idToken, nonce })"))
  assert.match(plugin, /setNonce\(hashedNonce\)/)
  assert.match(plugin, /put\("nonce", rawNonce\)/)
  assert.ok(captureSync.includes('supabase.auth.onAuthStateChange'))
  assert.ok(captureSync.includes('updateNativeAuthSession(session)'))
  assert.ok(captureSync.includes('clearNativeAuthSession()'))
  assert.ok(helper.includes('LocalCaptures.updateAuthSession'))
  assert.ok(plugin.includes('fun updateAuthSession(call: PluginCall)'))
  assert.ok(plugin.includes('fun clearAuthSession(call: PluginCall)'))
  assert.ok(repository.includes('EncryptedPreferences'))
  assert.ok(worker.includes('validAccessTokenForFutureSync()'))
  assert.ok(service.includes('CaptureSyncScheduler.enqueue(applicationContext)'))
})

test('Preview APK version is incremented and uses a persistent signing identity', () => {
  const gradle = read('android/app/build.gradle.kts')
  const workflow = read('.github/workflows/android-companion.yml')
  assert.match(read('android/gradle.properties'), /finanzas\.versionCode=81/)
  assert.match(read('android/gradle.properties'), /finanzas\.versionName=1\.0\.80/)
  assert.match(gradle, /isMinifyEnabled = true/)
  assert.match(gradle, /isShrinkResources = true/)
  assert.match(gradle, /proguard-rules\.pro/)
  assert.match(workflow, /assemblePreview/)
  assert.match(workflow, /apksigner verify/)
  assert.match(gradle, /applicationIdSuffix = "\.preview"/)
  assert.match(gradle, /versionNameSuffix = "-preview"/)
  assert.match(gradle, /create\("preview"\)/)
  assert.match(gradle, /hasPersistentPreviewSigning/)
  assert.match(gradle, /signingConfig = signingConfigs\.getByName\("preview"\)/)
  for (const secret of [
    'FINANZAS_PREVIEW_KEYSTORE_BASE64',
    'FINANZAS_PREVIEW_KEYSTORE_PASSWORD',
    'FINANZAS_PREVIEW_KEY_ALIAS',
    'FINANZAS_PREVIEW_KEY_PASSWORD',
  ]) {
    assert.match(workflow, new RegExp('secrets\\.' + secret))
  }
  assert.match(workflow, /base64 --decode/)
  assert.match(workflow, /FINANZAS_PREVIEW_KEYSTORE_PATH=/)
})


test('All visible edit forms focus the corresponding form after selecting a record', () => {
  const page = read('src/pages/Configuracion.jsx')
  const expense = read('src/components/gastos/ExpenseFormDialog.jsx')
  const income = read('src/components/ingresos/IncomeFormDialog.jsx')

  assert.match(page, /useScrollToForm\(mostrarFormPagoFijo, editingPagoFijoId\)/)
  assert.match(page, /useScrollToForm\(mostrarFormCuotas, editingCompraCuotasId\)/)
  assert.match(page, /useScrollToForm\(mostrarFormPresupuesto, editingPresupuestoId\)/)
  assert.match(expense, /fixed inset-0 z-\[70\]/)
  assert.match(income, /fixed inset-0 z-\[70\]/)
})

test('Dynamic account schema keeps ownership and supports account classifications', () => {
  const migration = read('supabase/migrations/20261119102400_add_dynamic_account_types.sql')
  const api = read('api/cuentas.js')

  assert.match(migration, /add column if not exists account_type text not null default 'bank'/)
  for (const type of ['bank', 'cash', 'debit_card', 'credit_card', 'digital_wallet', 'savings', 'other']) {
    assert.match(migration, new RegExp(`'${type}'`))
  }
  assert.match(api, /const ACCOUNT_TYPES = new Set/)
  assert.match(api, /createAuthenticatedClient\(req\)/)
  assert.match(api, /user_id: user\.id/)
  assert.match(api, /\.eq\('user_id', user\.id\)/)
  assert.match(api, /if \(req\.method === 'POST'\)/)
  assert.match(api, /includes\(req\.method\)/)
  assert.match(api, /req\.method === 'DELETE'/)
})

test('User account management is available from the main navigation and uses authenticated routes', () => {
  const page = read('src/pages/Cuentas.jsx')
  const sidebar = read('src/components/layout/Sidebar.jsx')
  const layout = read('src/components/layout/Layout.jsx')
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')

  assert.match(sidebar, /name: 'Cuentas'/)
  assert.match(layout, /const Cuentas = lazy\(\(\) => import\('@\/pages\/Cuentas'\)\)/)
  assert.match(layout, /activePage === 'Cuentas'/)
  assert.match(page, /apiFetch\('\/api\/cuentas'/)
  assert.match(page, /method: editingId \? 'PATCH' : 'POST'/)
  assert.match(page, /isActive: nextState/)
  assert.match(page, /Cuentas desactivadas/)
  assert.match(native, /ANDROID_MANAGEMENT_WRITE_PATHS/)
  assert.match(native, /forwardManagementWrite\(parsedUrl, method, init, sourceRequest\)/)
  assert.match(writer, /async function accountOperations/)
  assert.match(writer, /account\.is_active === false/)
  assert.match(writer, /\.eq\("user_id", userId\)/)
})

test('Inactive accounts remain in history but cannot receive new movements', () => {
  const picker = read('src/components/ui/AccountMethodPicker.jsx')
  const api = read('api/cuentas.js')
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')

  assert.match(picker, /account\.isActive !== false \|\| account\.id === accountId/)
  assert.match(picker, /disabled=\{disabled\}/)
  assert.match(api, /typeof body\.isActive !== 'boolean'/)
  assert.match(api, /patch\.is_active = body\.isActive/)
  assert.match(writer, /if \(account\.is_active === false\)/)
  assert.match(api, /Las cuentas se desactivan para conservar su historial/)
})


test('Android debug Preview APK uses the isolated Supabase backend, never Production', () => {
  const gradle = read('android/app/build.gradle.kts')
  const workflow = read('.github/workflows/android-companion.yml')

  assert.match(gradle, /FINANZAS_PREVIEW_SUPABASE_URL/)
  assert.match(gradle, /getByName\("debug"\)[\s\S]*quotedBuildConfig\(previewSupabaseUrl\.orEmpty\(\)\)/)
  assert.match(gradle, /FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY/)
  assert.match(gradle, /requiredEnvironment\("FINANZAS_PREVIEW_SUPABASE_URL"\)/)
  assert.match(workflow, /vars\.FINANZAS_PREVIEW_SUPABASE_URL/)
  assert.match(workflow, /vars\.FINANZAS_PREVIEW_SUPABASE_PUBLISHABLE_KEY/)
  assert.doesNotMatch(gradle, /xebgscmovaffrqckzpyz\.supabase\.co|brkckgaicoqkqdcwwftm\.supabase\.co/)
  assert.doesNotMatch(workflow, /xebgscmovaffrqckzpyz\.supabase\.co/)
})


test('Android forwards budget and payment writes through the authenticated Preview function', () => {
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')
  assert.match(native, /ANDROID_MANAGEMENT_WRITE_PATHS/)
  assert.match(native, /functions\/v1\/finance-management-write/)
  assert.match(native, /Authorization: 'Bearer ' \+ accessToken/)
  assert.match(writer, /auth\.getUser\(\)/)
  assert.match(writer, /\/api\/presupuestos/)
  assert.match(writer, /\/api\/pagos-fijos/)
  assert.match(writer, /\/api\/compras-cuotas/)
  assert.match(writer, /register_installment_payment/)
  assert.match(writer, /user_id: userId/)
  assert.doesNotMatch(writer, /SERVICE_ROLE/)
})

test('Android supports creating, editing, deleting and settling pending replenishments', () => {
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')
  assert.match(native, /'\/api\/compromisos'/)
  assert.match(native, /ANDROID_MANAGEMENT_WRITE_PATHS\.has\(parsedUrl\.pathname\)/)
  assert.match(native, /searchParams\.get\('resource'\) === 'reservations'/)
  assert.match(writer, /async function replenishments\(/)
  assert.match(writer, /from\("financial_items"\)\.insert\(\{ user_id: userId, item_kind: "replenishment"/)
  assert.match(writer, /from\("financial_items"\)\.update/)
  assert.match(writer, /from\("financial_items"\)\.delete\(\)/)
  assert.match(writer, /register_replenishment/)
  assert.match(writer, /p_idempotency_key: body\.idempotencyKey/)
  assert.match(writer, /item_kind", "replenishment/)
  assert.match(writer, /"\/api\/compromisos"/)
})

test('Android supports creating, editing, deleting and settling debts', () => {
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')
  assert.match(native, /'\/api\/deudas'/)
  assert.match(writer, /async function debts\(/)
  assert.match(writer, /from\("debts"\)\.insert/)
  assert.match(writer, /from\("debts"\)\.update/)
  assert.match(writer, /from\("debts"\)\.delete\(\)/)
  assert.match(writer, /register_debt_settlement/)
  assert.match(writer, /p_idempotency_key: body\.idempotencyKey/)
  assert.match(writer, /"\/api\/deudas"/)
})

test('Authenticated Android topbar preserves the status-bar safe area', () => {
  const navbar = read('src/components/layout/Navbar.jsx')
  const styles = read('src/styles/globals.css')

  assert.match(navbar, /className="app-topbar sticky top-0/)
  assert.doesNotMatch(navbar, /className="app-topbar[^"]*\b(?:py|pt|pb)-\d/)
  assert.doesNotMatch(navbar, /className="app-topbar[^"]*\bmin-h-/)
  assert.match(styles, /\.app-topbar\s*\{[^}]*padding-top:\s*calc\(0\.75rem \+ var\(--finance-safe-area-top\)\)/s)
  assert.match(styles, /\.app-topbar\s*\{[^}]*min-height:\s*calc\(4\.25rem \+ var\(--finance-safe-area-top\)\)/s)
})


test('Global quick-add lets users select expenses or income from every screen', () => {
  const navbar = read('src/components/layout/Navbar.jsx')
  const layout = read('src/components/layout/Layout.jsx')
  const expenses = read('src/components/gastos/TablaGastos.jsx')
  const incomes = [
    'src/components/ingresos/TablaIngresos.jsx',
    'src/components/ingresos/IncomePeriodHeader.jsx',
    'src/components/ingresos/IncomeList.jsx',
  ]
    .map((path) => read(path))
    .join(' ')

  assert.ok(navbar.includes('aria-haspopup="menu"'))
  assert.ok(navbar.includes('aria-label="Añadir movimiento"'))
  assert.ok(navbar.includes("seleccionarMovimiento('expense')"))
  assert.ok(navbar.includes("seleccionarMovimiento('income')"))
  assert.ok(layout.includes('onAdd={abrirNuevoMovimiento}'))
  assert.ok(layout.includes("import('@/pages/Gastos')"))
  assert.ok(layout.includes("import('@/pages/Ingresos')"))
  assert.ok(layout.includes('finanzas:open-new-expense'))
  assert.ok(layout.includes('finanzas:open-new-income'))
  assert.ok(expenses.includes("window.addEventListener('finanzas:open-new-expense'"))
  assert.ok(incomes.includes("window.addEventListener('finanzas:open-new-income'"))
})

test('Global quick-add Preview APK version is incremented for in-place installation', () => {
  const gradle = read('android/app/build.gradle.kts')
  assert.match(read('android/gradle.properties'), /finanzas\.versionCode=81/)
  assert.match(read('android/gradle.properties'), /finanzas\.versionName=1\.0\.80/)
})


test('La pantalla de acceso usa el logotipo original de Finanzas', () => {
  const landing = read('src/components/auth/LandingPage.jsx')

  assert.match(landing, /src="\/finanzas-logo-horizontal-dark\.svg"/)
  assert.match(landing, /src="\/finanzas-icon\.svg"/)
  assert.match(landing, /alt="Finanzas"/)
})
test('Android app lock uses biometric authentication with secure device-credential fallback', () => {
  const gradle = read('android/app/build.gradle.kts')
  const activity = read('android/app/src/main/java/com/finanzas/companion/MainActivity.kt')
  const plugin = read('android/app/src/main/java/com/finanzas/companion/AppLockPlugin.kt')
  const store = read('android/app/src/main/java/com/finanzas/companion/AppLockStore.kt')
  const settings = read('src/components/AppLockSettings.jsx')
  const ajustes = read('src/pages/Ajustes.jsx')
  const lockMark = read('android/app/src/main/res/drawable/finanzas_lock_mark.xml')

  assert.match(gradle, /androidx\.biometric:biometric:1\.1\.0/)
  assert.match(activity, /registerPlugin\(AppLockPlugin::class\.java\)/)
  assert.match(activity, /BiometricPrompt/)
  assert.match(activity, /Authenticators\.BIOMETRIC_STRONG/)
  assert.match(activity, /Authenticators\.DEVICE_CREDENTIAL/)
  assert.match(activity, /AppLockStore\.isEnabled/)
  assert.match(activity, /setRecentsScreenshotEnabled\(!lockEnabled\)/)
  assert.match(plugin, /confirmOwnerThenDisable\(call\)/)
  assert.match(activity, /coverProtectedContent\(\)/)
  assert.match(activity, /Color\.rgb\(8, 15, 28\)/)
  assert.match(activity, /Tu información financiera, protegida/)
  assert.match(activity, /finanzas_lock_mark/)
  assert.match(lockMark, /#10B981/)
  assert.match(lockMark, /#FBBF24/)
  assert.match(activity, /revealProtectedContent\(\)/)
  assert.match(activity, /decor\.addView\(/)
  assert.match(plugin, /canAuthenticate\(authenticators\)/)
  assert.match(plugin, /KeyguardManager/)
  assert.match(store, /getSharedPreferences\(PREFS/)
  assert.match(settings, /AppLock\.getStatus\(\)/)
  assert.match(settings, /AppLock\.setEnabled/)
  assert.match(settings, /PIN, patrón o contraseña/)
  assert.match(ajustes, /<AppLockSettings \/>/)
})

test('Android delega la eliminación de cuentas a la API común y conserva la protección del historial', () => {
  const native = read('src/lib/supabase.js')
  const writer = read('supabase/functions/finance-management-write/index.ts')
  const api = read('api/cuentas.js')

  assert.match(native, /ANDROID_MANAGEMENT_WRITE_PATHS/)
  assert.match(native, /forwardManagementWrite\(parsedUrl, method, init, sourceRequest\)/)
  assert.match(writer, /async function accountOperations/)
  assert.match(writer, /error\?\.code === "23503"/)
  assert.match(writer, /Desactívala para conservar todo su historial/)
  assert.match(api, /req\.method === 'DELETE'/)
})

test('el widget de saldo de Android está registrado, cifrado y se borra al cerrar sesión', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  const activity = read('android/app/src/main/java/com/finanzas/companion/MainActivity.kt')
  const store = read('android/app/src/main/java/com/finanzas/companion/BalanceWidgetStore.kt')
  const auth = read('src/contexts/AuthContext.jsx')
  assert.match(manifest, /android:name="\.BalanceWidgetProvider"/)
  assert.match(manifest, /android:exported="false"/)
  assert.match(activity, /registerPlugin\(BalanceWidgetPlugin::class\.java\)/)
  assert.match(store, /EncryptedPreferences\(/)
  assert.match(auth, /await clearDeviceStateAfterSignOut\(\)/)
  assert.match(read('src/lib/sign-out-cleanup.js'), /await clearBalanceWidget\(\)/)
})

test('el lector de PDF libera pdf.js con la tarea de carga y usa la versión compatible', () => {
  const reader = read('src/lib/pdf-statement-reader.js')
  assert.match(reader, /from 'pdfjs-dist\/legacy\/build\/pdf\.mjs'/)
  assert.match(reader, /pdfjs-dist\/legacy\/build\/pdf\.worker\.min\.mjs\?url/)
  assert.match(reader, /loadingTask\.destroy\(\)/)
  assert.doesNotMatch(reader, /pdf\.destroy\(/, 'en pdf.js 6 el documento no tiene destroy()')
})

test('la web oculta los ajustes que solo funcionan en la APK Android', () => {
  const ajustes = read('src/pages/Ajustes.jsx')
  assert.match(ajustes, /id: 'bancos'[\s\S]*?androidOnly: true/)
  assert.match(ajustes, /id: 'bloqueo'[\s\S]*?androidOnly: true/)
  assert.match(ajustes, /!section\.androidOnly \|\| isFinanzasAndroid\(\)/)
  const ia = read('src/components/AiProcessingConsentSettings.jsx')
  assert.match(ia, /isFinanzasAndroid\(\) && \([\s\S]*?Anonimizar nombres en Bizum y transferencias/)
})

test('la compilación de producción genera también el App Bundle firmado para Google Play', () => {
  const workflow = read('.github/workflows/android-production.yml')
  assert.match(workflow, /:app:assembleRelease :app:bundleRelease/)
  assert.match(workflow, /jarsigner -verify "\$aab"/)
  assert.match(workflow, /name: finanzas-mobile-production-aab/)
  assert.match(workflow, /bundle\/release\/app-release\.aab/)
})

test('Android back asks the web app first and needs two presses to leave', () => {
  const mainActivity = read('android/app/src/main/java/com/finanzas/companion/MainActivity.kt')
  assert.match(mainActivity, /onBackPressedDispatcher\.addCallback/)
  assert.match(mainActivity, /window\.__finanzasBack/)
  assert.match(mainActivity, /Pulsa atrás otra vez para salir/)
  const layout = read('src/components/layout/Layout.jsx')
  assert.match(layout, /window\.__finanzasBack = \(\) =>/)
})
