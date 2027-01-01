package com.finanzas.companion

import android.app.Notification
import android.content.ComponentName
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

object CaptureEvents {
    @Volatile
    var onChanged: (() -> Unit)? = null
}

class NotificationCaptureService : NotificationListenerService() {
    private lateinit var captureStore: CaptureStore
    private lateinit var incomeCaptureStore: IncomeCaptureStore

    override fun onCreate() {
        super.onCreate()
        Log.i(TAG, "Servicio de captura creado por Android.")
        captureStore = CaptureStore(applicationContext)
        incomeCaptureStore = IncomeCaptureStore(applicationContext)
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        try {
            handlePostedNotification(sbn)
        } catch (error: Exception) {
            // A malformed notification or encrypted-preferences error must never
            // terminate the listener callback and block later bank notifications.
            Log.e(TAG, "No se pudo procesar una notificación bancaria de ${sbn.packageName}.", error)
        }
    }

    /** Returns true when the notice became a new local capture (not a duplicate). */
    private fun handlePostedNotification(sbn: StatusBarNotification): Boolean {
        // Resolve the app against the financial-source allowlist before reading any
        // notification extras (including messaging-style android.messages). Personal
        // and unknown apps are ignored without inspecting their notification content.
        val appLabel = try {
            val applicationInfo = packageManager.getApplicationInfo(sbn.packageName, 0)
            packageManager.getApplicationLabel(applicationInfo).toString()
        } catch (_: Exception) {
            sbn.packageName.substringAfterLast('.')
        }
        val knownSource = NotificationSource.fromPackage(sbn.packageName, appLabel)
        // Every financial app, including BBVA and Revolut, must be explicitly
        // selected by the user. This prevents recognized-but-unselected apps
        // from feeding the capture inbox.
        val authorized = runCatching {
            BankAppAuthorizationStore(applicationContext)
                .authorizedPackages().contains(sbn.packageName)
        }.onFailure {
            Log.e(TAG, "No se pudieron leer las autorizaciones bancarias.", it)
        }.getOrDefault(false)
        if (!authorized) return false

        val source = knownSource ?: NotificationSource(
            sourceApp = "android:${sbn.packageName}",
            packageName = sbn.packageName,
            label = appLabel.take(100).ifBlank { sbn.packageName.substringAfterLast('.') },
            isBank = true
        )
        Log.i(TAG, "Aviso bancario recibido desde ${sbn.packageName}; fuente=${source.sourceApp}.")
        val notification = sbn.notification ?: run {
            Log.w(TAG, "El aviso bancario no contiene objeto Notification.")
            return false
        }
        val extras = notification.extras ?: run {
            Log.w(TAG, "El aviso bancario no contiene extras.")
            return false
        }

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val textParts = listOf(
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString(),
            extras.getCharSequence(Notification.EXTRA_TEXT)?.toString(),
            extras.getCharSequence(Notification.EXTRA_SUMMARY_TEXT)?.toString(),
            extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString(),
            extras.getCharSequence(Notification.EXTRA_TITLE_BIG)?.toString(),
            extras.getCharSequence(Notification.EXTRA_INFO_TEXT)?.toString(),
            extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)?.toString(),
            notification.tickerText?.toString()
        ).filterNot { it.isNullOrBlank() }.distinct()

        // Messaging-style notifications (and some bank app versions) keep the
        // actual transaction text in android.messages instead of EXTRA_TEXT.
        val messageLines = extras.getParcelableArray("android.messages")
            ?.mapNotNull { item ->
                (item as? Bundle)?.getCharSequence("text")?.toString()
                    ?.takeIf(String::isNotBlank)
            }
            .orEmpty()
        val textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.mapNotNull { it?.toString()?.takeIf(String::isNotBlank) }
            .orEmpty()
        val combinedText = (textParts + messageLines + textLines).distinct().joinToString("\n")
        if (title.isNullOrBlank() && combinedText.isBlank()) return false

        val notificationKey = "${sbn.packageName}:${sbn.key}"
        // Wallet payment alerts are expenses, but a Wallet refund
        // ("Se ha reembolsado en la tarjeta…") is money coming back.
        val incomeClassification = if (source.isWallet &&
            !IncomeNotificationClassifier.isRefund(title, combinedText)
        ) {
            IncomeNotificationClassifier.classify(null, null)
        } else {
            IncomeNotificationClassifier.classify(
                title,
                combinedText,
                isFinancialSource = source.isBank
            )
        }
        Log.i(TAG, "Clasificación local del aviso: ${incomeClassification.decision}; motivo=${incomeClassification.reason}.")
        if (incomeClassification.decision != IncomeNoticeDecision.IGNORE) {
            val candidateId = java.util.UUID.randomUUID().toString()
            val added = incomeCaptureStore.add(
                source = source,
                classification = incomeClassification,
                occurredAtMillis = sbn.postTime,
                notificationKey = notificationKey,
                rawNotificationText = NotificationParser.stripWalletCardDigits(
                    source,
                    NotificationRedactor.redact(title.orEmpty() + "\n" + combinedText, NotificationPrivacySettingsStore(applicationContext).shouldRedactPeople())
                ),
                candidateId = candidateId
            )
            if (added) {
                PossibleIncomeNotifier.show(
                    applicationContext,
                    candidateId = candidateId,
                    sourceLabel = source.label,
                    amountCents = incomeClassification.amountCents
                )
                CaptureSyncScheduler.enqueue(applicationContext)
            }
            CaptureEvents.onChanged?.invoke()
            return added
        }
        // Only cash withdrawals are excluded; transfers between accounts are now captured.
        if (IncomeNotificationClassifier.shouldSkipExpense(title, combinedText)) return false

        val rawNotificationText = NotificationRedactor.redact(
            title.orEmpty() + "\n" + combinedText,
            NotificationPrivacySettingsStore(applicationContext).shouldRedactPeople()
        )
        val parsed = NotificationParser.parse(
            source = source,
            title = title,
            text = combinedText,
            occurredAtMillis = sbn.postTime,
            notificationKey = notificationKey
        )?.copy(rawNotificationText = rawNotificationText)

        if (parsed == null) {
            var forwarded = false
            // Do not let a local parsing miss prevent the bank-notice AI from
            // deciding whether this is income, expense, or genuinely ambiguous.
            if (BankNotificationAiFallback.shouldForward(title, combinedText)) {
                Log.i(TAG, "Aviso bancario no reconocido localmente; se envía a revisión IA.")
                val pendingClassification = IncomeNoticeClassification(
                    decision = IncomeNoticeDecision.NEEDS_REVIEW,
                    amountCents = null,
                    reason = "Movimiento bancario pendiente de clasificación por IA"
                )
                val candidateId = java.util.UUID.randomUUID().toString()
                val added = incomeCaptureStore.add(
                    source = source,
                    classification = pendingClassification,
                    occurredAtMillis = sbn.postTime,
                    notificationKey = notificationKey,
                    rawNotificationText = rawNotificationText,
                    candidateId = candidateId
                )
                if (added) {
                    BankNotificationAiFallback.show(applicationContext, candidateId, source.label)
                    CaptureSyncScheduler.enqueue(applicationContext)
                }
                forwarded = added
            }
            CaptureEvents.onChanged?.invoke()
            return forwarded
        }

        val result = captureStore.add(parsed)
        if (!result.wasDuplicate) {
            // Notify immediately from the listener process, without waiting for
            // backend sync. The expense remains pending for the user's review.
            PossibleIncomeNotifier.showExpense(
                applicationContext,
                captureId = result.capture.id,
                sourceLabel = source.label,
                amountCents = result.capture.amountCents
            )
            CaptureSyncScheduler.enqueue(applicationContext)
        }
        CaptureEvents.onChanged?.invoke()
        return !result.wasDuplicate
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        Log.i(TAG, "Servicio de escucha de notificaciones conectado.")
        catchUpActiveNotifications()
        CaptureEvents.onChanged?.invoke()
    }

    /**
     * When the phone killed the app, bank notices posted meanwhile never reached
     * onNotificationPosted. On reconnection, process the bank notices still shown
     * in the notification shade. The local stores discard ones already captured.
     */
    private fun catchUpActiveNotifications() {
        val active = runCatching { activeNotifications }.getOrNull() ?: return
        val oldest = System.currentTimeMillis() - CATCH_UP_WINDOW_MS
        var processed = 0
        var recovered = 0
        active.filter { it.postTime >= oldest && it.packageName != packageName }
            .sortedBy { it.postTime }
            .forEach { sbn ->
                try {
                    if (handlePostedNotification(sbn)) recovered++
                    processed++
                } catch (error: Exception) {
                    Log.e(TAG, "No se pudo recuperar un aviso pendiente de ${sbn.packageName}.", error)
                }
            }
        // Notices captured only now arrived while the phone had Finanzas closed.
        runCatching { RecoveredNoticesStore(applicationContext).add(recovered) }
        Log.i(TAG, "Revisados $processed avisos pendientes; recuperados $recovered.")
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        Log.w(TAG, "Servicio de escucha desconectado; se solicitará volver a enlazarlo.")
        // HyperOS/Android can disconnect notification listeners when reclaiming
        // background processes. Ask the system to bind this listener again.
        runCatching {
            NotificationListenerService.requestRebind(
                ComponentName(this, NotificationCaptureService::class.java)
            )
        }
    }

    private companion object {
        const val TAG = "FinanzasNotificationCapture"
        const val CATCH_UP_WINDOW_MS = 24 * 60 * 60 * 1000L
    }
}
