import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { classifyIncomeNotice, classifyExplicitBankNotificationDirection } from '../supabase/functions/notification-capture-sync/finance-intelligence.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('cada app bancaria se asigna a una cuenta y Google Wallet se rechaza', () => {
  const source = read('supabase/functions/notification-capture-sync/index.ts')
  assert.ok(source.includes('function resolveMappedAccount'))
  assert.ok(source.includes('const bankSources = capture.sources.filter((source) => !source.isWallet)'))
  assert.ok(source.includes('const activeMappings = mappings.filter((mapping) => mapping.is_active)'))
  assert.ok(source.includes('mapping.source_app === bankSource.sourceApp'))
  assert.ok(source.includes('if (bankSources.length === 1)'))
  assert.ok(source.includes('if (activeMappings.length !== 1) return null'))
  assert.ok(source.includes('if (walletSources.length > 0)'))
  assert.ok(source.includes('Google Wallet no está autorizada como fuente de capturas.'))
  assert.ok(source.includes('A bank notification must never post or mutate an existing transaction.'))
  assert.ok(source.includes('const autoPost = false'))
  assert.doesNotMatch(source, /\.update\(\{ description: capture\.merchant \}\)/)
  assert.doesNotMatch(source, /capture\\.isPaired\\s*&&/)
  assert.doesNotMatch(source, /card_last4|cardLast4/)
})
test('la pantalla vincula solo aplicación y cuenta y explica el tratamiento de datos', () => {
  const screen = read('src/pages/CapturasAutomaticas.jsx')
  assert.match(screen, /Vincular aplicaciones con tus cuentas/)
  assert.match(screen, /Aplicación del banco/)
  assert.match(screen, /Cuenta que recibe el cargo/)
  assert.match(screen, /No se envía el texto completo del aviso ni se solicitan o almacenan datos de tarjetas bancarias/)
  assert.match(screen, /empareja Wallet por importe, comercio y hora/)
  assert.match(screen, /isExactAccountNameMatch/)
  assert.match(screen, /persistAccountMapping/)
  assert.match(screen, /selectionChange: true/)
  assert.match(screen, /Vinculada automáticamente con tu cuenta/)
  assert.match(screen, /Cambio guardado automáticamente/)
  assert.match(screen, /onConflict: 'user_id,source_app'/)
  assert.doesNotMatch(screen, /mappingCardLast4|cardLast4|card_last4|Últimos 4 dígitos|últimos cuatro dígitos/)
})

test('la migración elimina los campos heredados y fija una cuenta por app y usuario', () => {
  const migration = read('supabase/migrations/20261119143000_remove_card_suffix_notification_mappings.sql')
  assert.match(migration, /drop column if exists card_last4/i)
  assert.match(migration, /unique \(user_id, source_app\)/i)
  assert.match(migration, /row_number\(\) over/i)
  assert.match(migration, /notify pgrst, 'reload schema'/i)
})

test('Android identifica el origen por paquete y empareja por importe, comercio y tiempo', () => {
  const parser = read('android/app/src/main/java/com/finanzas/companion/NotificationParser.kt')
  const store = read('android/app/src/main/java/com/finanzas/companion/CaptureStore.kt')
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  assert.match(parser, /val REVOLUT = NotificationSource/)
  assert.match(parser, /com\.revolut\.revolut/)
  assert.match(parser, /com\.bbva\.bbvacontigo/)
  assert.match(parser, /com\.google\.android\.apps\.walletnfcrel/)
  assert.match(parser, /sourceApp = "android:\$normalizedPackage"/)
  assert.match(parser, /transactionSignal/)
  assert.match(service, /NotificationSource\.fromPackage\(sbn\.packageName, appLabel\)/)
  assert.match(service, /BankAppAuthorizationStore\(applicationContext\)/)
  assert.match(service, /authorizedPackages\(\)\.contains\(sbn\.packageName\)/)
  assert.match(service, /sbn\.key/)
  assert.match(parser, /normalizedCombined = combined\.replace/)
  assert.match(store, /item\.merchantKey == payment\.merchantKey/)
  assert.match(store, /item\.amountCents == payment\.amountCents/)
  assert.match(store, /abs\(item\.occurredAtMillis - payment\.occurredAtMillis\) <= PAIR_WINDOW_MS/)
  assert.match(store, /PAIR_WINDOW_MS = 3 \* 60 \* 1000L/)
  assert.match(store, /possiblePairIndexes\.size == 1/)
  assert.doesNotMatch(parser + store, /cardLast4|cardEnding/)
})

test('las apps autorizadas registran gastos salientes y mantienen los ingresos en revisión', () => {
  const classifier = read('android/app/src/main/java/com/finanzas/companion/IncomeNotificationClassifier.kt')
  const parser = read('android/app/src/main/java/com/finanzas/companion/NotificationParser.kt')
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const screen = read('src/pages/CapturasAutomaticas.jsx')

  assert.match(classifier, /private val outgoingSignal = Regex/)
  assert.ok(classifier.includes(String.raw`pago\s+(?:realizado|enviado|emitido|con\s+tarjeta)`))
  assert.match(classifier, /compra/)
  assert.ok(classifier.includes(String.raw`card\s+(?:payment|purchase|used)`))
  assert.ok(classifier.indexOf('if (outgoingSignal.containsMatchIn(combined))') < classifier.lastIndexOf('val amount = extractAmountCents(combined)'))
  assert.match(parser, /transactionSignal/)
  assert.match(parser, /"Movimiento bancario"/)
  assert.match(service, /incomeClassification.decision != IncomeNoticeDecision.IGNORE/)
  assert.match(service, /NotificationParser\.parse\(/)
  assert.match(screen, /aplicaciones bancarias puede analizar Finanzas/)
  assert.match(screen, /Gastos pendientes/)
  assert.match(screen, /Ingresos pendientes/)
  assert.match(screen, /<>/)
})

test('las apps instaladas requieren autorización explícita y la lista se cifra localmente', () => {
  const store = read('android/app/src/main/java/com/finanzas/companion/BankAppAuthorizationStore.kt')
  const picker = read('android/app/src/main/java/com/finanzas/companion/BankAppAuthorizationPlugin.kt')
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  const screen = read('src/pages/CapturasAutomaticas.jsx')
  assert.match(store, /EncryptedPreferences/)
  assert.match(store, /authorized_packages/)
  assert.match(picker, /CATEGORY_LAUNCHER/)
  assert.match(picker, /setAuthorizedPackages/)
  assert.match(manifest, /android.intent.category.LAUNCHER/)
  assert.match(screen, /Aplicaciones autorizadas/)
  assert.match(screen, /Guardar autorizaciones/)
})

test('el flujo nativo no persiste ni sincroniza datos de tarjetas', () => {
  const parser = read('android/app/src/main/java/com/finanzas/companion/NotificationParser.kt')
  const store = read('android/app/src/main/java/com/finanzas/companion/CaptureStore.kt')
  const plugin = read('android/app/src/main/java/com/finanzas/companion/LocalCapturesPlugin.kt')
  const worker = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureSyncWorker.kt')
  const edge = read('supabase/functions/notification-capture-sync/index.ts')
  const jsParser = read('src/lib/notification-parser.js')
  assert.doesNotMatch([parser, store, plugin, worker, edge, jsParser].join('\n'), /cardLast4|card_last4|cardEnding/)
  assert.match(store, /persist\(captures\)/)
})

test('Android sincroniza en segundo plano con sesión cifrada y red disponible', () => {
  const gradle = read('android/app/build.gradle.kts')
  const worker = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureSyncWorker.kt')
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const auth = read('android/app/src/main/java/com/finanzas/companion/SupabaseAuthRepository.kt')
  const sync = read('src/components/NotificationCaptureSync.jsx')
  assert.match(gradle, /androidx\.work:work-runtime-ktx/)
  assert.match(worker, /NetworkType\.CONNECTED/)
  assert.match(worker, /validAccessTokenForFutureSync/)
  assert.match(worker, /Authorization", "Bearer \$token"/)
  assert.match(service, /CaptureSyncScheduler\.enqueue/)
  assert.match(auth, /secureStore\.putString\(SESSION_KEY/)
  assert.ok(auth.includes('clearCapturesWhenAccountChanges'))
  assert.ok(auth.includes('CaptureStore(appContext).clear()'))
  assert.match(sync, /updateNativeAuthSession/)
  assert.match(sync, /clearNativeAuthSession/)
})

test('el módulo de capturas no figura como apartado principal y centraliza permisos', () => {
  const settings = read('src/pages/Ajustes.jsx')
  const layout = read('src/components/layout/Layout.jsx')
  const automation = read('src/pages/Automatizaciones.jsx')
  const captures = read('src/pages/CapturasAutomaticas.jsx')
  assert.doesNotMatch(settings, /Capturas automáticas/)
  assert.match(layout, /Movimientos pendientes/)
  assert.match(automation, /reglas de los comercios/i)
  assert.doesNotMatch(automation, /Detección en segundo plano|Permisos Android|Acceso a notificaciones/)
  assert.match(captures, /mode === 'settings'/)
  const reviewMarkup = captures.slice(captures.lastIndexOf('\n  return (\n    <section'))
  assert.doesNotMatch(reviewMarkup, /Aplicaciones autorizadas|Vincular aplicaciones con tus cuentas/)
  const preferences = read('src/pages/Ajustes.jsx')
  assert.doesNotMatch(automation, /CapturasAutomaticas mode="settings"/)
  assert.match(preferences, /CapturasAutomaticas mode="settings"/)
  assert.doesNotMatch(captures, /Ajustes de notificaciones|Acceso a notificaciones|Sincronizar ahora/)

})


test('las capturas nuevas quedan en revisión y no generan gastos registrados automáticamente', () => {
  const edge = read('supabase/functions/notification-capture-sync/index.ts')
  assert.ok(edge.includes('A bank notification must never post or mutate an existing transaction.'))
  assert.ok(edge.includes('let transactionId: string | null = null'))
  assert.ok(edge.includes('const autoPost = false'))
  assert.doesNotMatch(edge, /\.update\(\{ description: capture\.merchant \}\)/)
  assert.ok(edge.includes('status: autoPost ? "posted" : "needs_review"'))
  assert.doesNotMatch(edge, /from\\("transactions"\\)\\s*\\.insert/)
  assert.doesNotMatch(edge, /registeredExpenses/)
})

test('Android avisa de ingresos y gastos pendientes desde el servicio local', () => {
  const notifier = read('android/app/src/main/java/com/finanzas/companion/PossibleIncomeNotifier.kt')
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  assert.match(notifier, /fun show\(context: Context/)
  assert.match(notifier, /fun showExpense\(context: Context/)
  assert.match(notifier, /Posible ingreso detectado/)
  assert.match(notifier, /Posible gasto detectado/)
  assert.match(notifier, /finanzas-pending-movements/)
  assert.match(notifier, /finanzas_route", "income-review"/)
  assert.match(service, /PossibleIncomeNotifier\.show\(/)
  assert.match(service, /PossibleIncomeNotifier\.showExpense\(/)
  assert.match(service, /if \(!result\.wasDuplicate\)/)
})

test('el aviso llega tanto desde la sincronización en segundo plano como desde la app abierta', () => {
  const worker = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureSyncWorker.kt')
  const plugin = read('android/app/src/main/java/com/finanzas/companion/LocalCapturesPlugin.kt')
  const nativeCaptures = read('src/lib/native-captures.js')
  assert.match(worker, /ExpenseRegisteredNotifier\.show\(applicationContext, expense\)/)
  assert.match(plugin, /fun showRegisteredExpenses\(call: PluginCall\)/)
  assert.match(plugin, /ExpenseRegisteredNotifier\.show\(getContext\(\)\.applicationContext, expense\)/)
  assert.match(nativeCaptures, /LocalCaptures\.showRegisteredExpenses\(\{ expenses: data\.registeredExpenses \}\)/)
})

 
test('el selector muestra iconos originales y sugiere bancos sin autorizar automáticamente', () => {
  const plugin = read('android/app/src/main/java/com/finanzas/companion/BankAppAuthorizationPlugin.kt')
  const screen = read('src/pages/CapturasAutomaticas.jsx')
  assert.match(plugin, /pm\.getApplicationIcon\(pkg\)/)
  assert.match(plugin, /data:image\/png;base64,/)
  assert.match(plugin, /iconDataUrl/)
  assert.match(screen, /KNOWN_FINANCIAL_APPS/)
  assert.match(screen, /com\.bbva\.bbvacontigo/)
  assert.match(screen, /es\.lacaixa\.mobile\.android\.newwapicon/)
  assert.match(screen, /function suggestFinancialApp/)
  assert.match(screen, /iconDataUrl/)
  assert.match(screen, /checked=\{authorizedBankPackages\.includes\(app\.packageName\)\}/)
  assert.match(screen, /financial-apps-catalog\.json/)
  assert.match(screen, /setCatalogStatus\('online'\)/)
  assert.match(screen, /Tu lista de aplicaciones permanece en este móvil/)
  assert.match(screen, /recognized \|\| previouslyAuthorized/)
  assert.match(screen, /Autorizada · fuera del catálogo/)
  assert.doesNotMatch(screen, /Posible app de pagos/)
})


test('la clasificación de ingresos capturados usa reglas locales y deja transferencias ambiguas sin categoría', () => {
  const categories = [
    { id: 'payroll', name: 'Nómina' },
    { id: 'refunds', name: 'Devoluciones' },
    { id: 'interest', name: 'Ingresos financieros' },
    { id: 'benefits', name: 'Prestaciones' },
    { id: 'other', name: 'Otros ingresos' },
  ]
  const payroll = classifyIncomeNotice('NOMINA RECIBIDA - EMPRESA EJEMPLO', categories)
  assert.equal(payroll.category?.name, 'Nómina')
  assert.ok(payroll.confidence >= 0.9)
  assert.equal(payroll.requiresReview, false)

  const refund = classifyIncomeNotice('CASHBACK DEVOLUCION COMPRA', categories)
  assert.equal(refund.category?.name, 'Devoluciones')
  assert.equal(refund.requiresReview, false)

  const explicitRefund = classifyIncomeNotice('DEVOLUCION ABONADA 15 EUR', categories)
  assert.equal(explicitRefund.category?.name, 'Devoluciones')
  assert.equal(explicitRefund.confidence, 0.94)

  const pluralInterest = classifyIncomeNotice('INTERESES ABONADOS 2 EUR', categories)
  assert.equal(pluralInterest.category?.name, 'Ingresos financieros')
  assert.equal(pluralInterest.confidence, 0.94)
  assert.equal(pluralInterest.requiresReview, false)

  const ambiguous = classifyIncomeNotice('TRANSFERENCIA RECIBIDA - PAGO SERVICIOS', categories)
  assert.equal(ambiguous.category, null)
  assert.equal(ambiguous.confidence, 0)
  assert.equal(ambiguous.requiresReview, true)

  const edge = read('supabase/functions/notification-capture-sync/index.ts')
  assert.match(edge, /classifyIncomeNotice\(candidate\.reason, incomeCategories/)
  assert.doesNotMatch(edge, /classifyUnknownWithOpenAI|generativelanguage\.googleapis\.com/)
})


test('Android ya no excluye transferencias entre cuentas y conserva el filtro de retiradas de efectivo', () => {
  const classifier = read('android/app/src/main/java/com/finanzas/companion/IncomeNotificationClassifier.kt')
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  assert.doesNotMatch(classifier, /ownTransferSignal|cuentas propias|transferencia interna/)
  assert.match(classifier, /cashWithdrawalSignal/)
  assert.match(classifier, /explicitRefundSignal/)
  assert.match(classifier, /loanReturnSignal/)
  assert.ok(classifier.indexOf('explicitRefundSignal.containsMatchIn(combined)') < classifier.indexOf('failedSignal.containsMatchIn(combined)'))
  assert.match(classifier, /Retirada de efectivo: no es un gasto/)
  assert.match(service, /Only cash withdrawals are excluded; transfers between accounts are now captured/)
})

test('AI lab applies deterministic bank-notification safeguards and displays the actual provider', () => {
  const edge = read('supabase/functions/finance-ai-lab/index.ts')
  const screen = read('src/pages/LaboratorioIA.jsx')
  assert.match(edge, /function explicitNotificationRule/)
  assert.ok(edge.includes('const notificationRule = explicitNotificationRule(description)'))
  assert.ok(edge.includes('const notificationRule = explicitNotificationRule(item.description)'))
  assert.match(edge, /ruleOverride: true/)
  assert.ok(edge.includes("desde tu cuenta"))
  assert.match(edge, /reembolso|devolucion/)
  assert.ok(screen.includes("result.provider || 'IA'"))
  assert.doesNotMatch(screen, /Análisis de Gemini/)
  assert.match(screen, /Devolución de préstamo/)
})


test('la IA analiza el aviso bancario original para decidir ingreso, gasto o ambiguo en cualquier banco autorizado', () => {
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const captureStore = read('android/app/src/main/java/com/finanzas/companion/CaptureStore.kt')
  const incomeStore = read('android/app/src/main/java/com/finanzas/companion/IncomeCaptureStore.kt')
  const worker = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureSyncWorker.kt')
  const edge = read('supabase/functions/notification-capture-sync/index.ts')
  const ai = read('supabase/functions/notification-capture-sync/finance-ai.js')

  assert.match(service, /rawNotificationText = \(title\.orEmpty\(\)/)
  assert.match(captureStore, /rawNotificationText: String = ""/)
  assert.match(captureStore, /put\("rawNotificationText"/)
  assert.match(incomeStore, /rawNotificationText: String = ""/)
  assert.match(incomeStore, /put\("rawNotificationText"/)
  assert.match(worker, /put\("notificationText", capture\.rawNotificationText\)/)
  assert.match(worker, /put\("notificationText", candidate\.rawNotificationText\)/)
  assert.match(edge, /classifyBankNotificationWithCloudflare/)
  assert.match(edge, /notificationAnalysis\?\.direction === "income"/)
  assert.match(edge, /notificationAnalysis\?\.direction === "expense"/)
  assert.match(ai, /enum: \["income", "expense", "unknown"\]/)
  assert.match(ai, /Bizum recibido es income y uno enviado es expense/)
  assert.match(ai, /requiresReview: true/)
  assert.match(ai, /CLOUDFLARE_ACCOUNT_ID/)
  assert.doesNotMatch(ai, /OPENAI_ENABLED = true/)
})


test('los avisos bancarios no entendidos localmente se envían a IA y generan un aviso neutral', () => {
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const fallback = read('android/app/src/main/java/com/finanzas/companion/BankNotificationAiFallback.kt')
  assert.match(service, /BankNotificationAiFallback\.shouldForward\(title, combinedText\)/)
  assert.match(service, /Movimiento bancario pendiente de clasificación por IA/)
  assert.match(service, /rawNotificationText = rawNotificationText/)
  assert.match(service, /BankNotificationAiFallback\.show\(applicationContext, candidateId, source\.label\)/)
  assert.match(fallback, /fun shouldForward\(title: String\?, text: String\?\)/)
  assert.match(fallback, /transactionSignal\.containsMatchIn\(combined\) \|\| moneySignal\.containsMatchIn\(combined\)/)
  assert.match(fallback, /Movimiento bancario detectado/)
  assert.match(fallback, /No se ha modificado tu saldo/)
  assert.match(fallback, /excludedSignal/)
  assert.match(fallback, /failedSignal/)
})


test('el listener procesa bancos reconocidos sin depender del almacén cifrado y sobrevive a errores', () => {
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const manifest = read('android/app/src/main/AndroidManifest.xml')

  assert.match(manifest, /android:name="\.NotificationCaptureService"[\s\S]*android:exported="true"/)
  assert.match(manifest, /android:permission="android\.permission\.BIND_NOTIFICATION_LISTENER_SERVICE"/)
  assert.match(manifest, /android\.service\.notification\.NotificationListenerService/)
  assert.match(service, /val knownSource = NotificationSource\.fromPackage\(sbn\.packageName, appLabel\)/)
  assert.match(service, /val manuallyAuthorized = knownSource == null &&/)
  assert.match(service, /runCatching\s*\{[\s\S]*authorizedPackages\(\)/)
  assert.match(service, /override fun onNotificationPosted\(sbn: StatusBarNotification\)\s*\{\s*try\s*\{\s*handlePostedNotification\(sbn\)/)
  assert.match(service, /Log\.e\(TAG, "No se pudo procesar una notificación bancaria/)
  assert.match(service, /Log\.i\(TAG, "Servicio de escucha de notificaciones conectado/)
  assert.match(service, /NotificationListenerService\.requestRebind/)
})


test('la notificación bancaria genera un aviso local sin releer el almacén tras guardarla', () => {
  const service = read('android/app/src/main/java/com/finanzas/companion/NotificationCaptureService.kt')
  const store = read('android/app/src/main/java/com/finanzas/companion/IncomeCaptureStore.kt')
  const notifier = read('android/app/src/main/java/com/finanzas/companion/PossibleIncomeNotifier.kt')
  assert.match(service, /override fun onNotificationPosted[\s\S]*handlePostedNotification/)
  assert.match(service, /Aviso bancario recibido desde/)
  assert.match(service, /Clasificación local del aviso/)
  assert.match(service, /val candidateId = java\.util\.UUID\.randomUUID\(\)\.toString\(\)/)
  assert.match(service, /PossibleIncomeNotifier\.show\([\s\S]*candidateId = candidateId/)
  assert.doesNotMatch(service, /incomeCaptureStore\.readAll\(\)\.firstOrNull/)
  assert.match(store, /candidateId: String = UUID\.randomUUID\(\)\.toString\(\)/)
  assert.match(store, /id = candidateId/)
  assert.match(notifier, /manager\.notify\("pending-\$itemId"/)
})

test('las frases de abono recibidas se clasifican como ingreso y retiran la copia antigua de gastos pendientes', () => {
  assert.equal(classifyExplicitBankNotificationDirection('Jose S.G. Te ha enviado 310 €'), 'income')
  assert.equal(classifyExplicitBankNotificationDirection('Has enviado 310 € a Revolut'), 'expense')
  assert.equal(classifyExplicitBankNotificationDirection('Te ha enviado y has enviado 310 €'), null)

  const edge = read('supabase/functions/notification-capture-sync/index.ts')
  assert.match(edge, /classifyExplicitBankNotificationDirection\(capture\.notificationText\)/)
  assert.match(edge, /resolvedDirection === "income"/)
  assert.match(edge, /\.update\(\{ status: "ignored" \}\)/)
  assert.match(edge, /\.eq\("pair_key", pairKey\)/)
  assert.match(edge, /duplicateOfReclassifiedCapture/)
  assert.match(edge, /status: "needs_review"/)
})

test('el gasto de una notificación puede conciliarse con un pago fijo sin insertar otro gasto', () => {
  const screen = read('src/pages/CapturasAutomaticas.jsx')
  const migration = read('supabase/migrations/20261201190725_link_existing_fixed_payment.sql')
  assert.match(screen, /findFixedPaymentReconciliation/)
  assert.match(screen, /link_existing_fixed_payment/)
  assert.match(screen, /pendingFixedLink/)
  assert.match(screen, /Vincular sin duplicar/)
  assert.match(migration, /security invoker/i)
  assert.match(migration, /insert into public\.fixed_payment_records/i)
  assert.match(migration, /from public\.transactions/i)
  assert.doesNotMatch(migration, /insert into public\.transactions/i)
})
