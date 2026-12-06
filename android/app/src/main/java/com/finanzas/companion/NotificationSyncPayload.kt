package com.finanzas.companion

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Single source of the notification-capture-sync request body (task 7.11).
 * Both the background worker and the in-app synchronisation (LocalCapturesPlugin.getSyncPayload)
 * send exactly this payload: same redacted text, same AI consent and same privacy preference.
 */
object NotificationSyncPayload {
    fun build(
        captures: List<LocalCapture>,
        incomeCandidates: List<LocalIncomeCandidate>,
        canSendNotificationText: Boolean,
        redactTransferNames: Boolean,
    ): JSONObject = JSONObject()
        .put("redactTransferNames", redactTransferNames)
        .put("captures", JSONArray().apply {
            captures.forEach { capture ->
                put(JSONObject()
                    .put("id", capture.id)
                    .put("merchant", capture.merchant)
                    .put("merchantKey", capture.merchantKey)
                    .put("amountCents", capture.amountCents)
                    .put("currencyCode", capture.currencyCode)
                    .put("occurredAtMillis", capture.occurredAtMillis)
                    .put("accountName", capture.accountName ?: JSONObject.NULL)
                    .put("categorySuggestion", capture.categorySuggestion ?: JSONObject.NULL)
                    .put("sources", JSONArray().apply {
                        capture.sources.sortedBy { it.sourceApp }.forEach { source ->
                            put(JSONObject()
                                .put("sourceApp", source.sourceApp)
                                .put("packageName", source.packageName)
                                .put("label", source.label)
                                .put("isBank", source.isBank))
                        }
                    })
                    .put("isPaired", capture.isPaired)
                    .apply {
                        if (canSendNotificationText) {
                            put("notificationText", NotificationRedactor.redact(capture.rawNotificationText, redactTransferNames))
                        }
                    })
            }
        })
        .put("incomeCandidates", JSONArray().apply {
            incomeCandidates.forEach { candidate ->
                put(JSONObject()
                    .put("id", candidate.id)
                    .put("sourceApp", candidate.source.sourceApp)
                    .put("packageName", candidate.source.packageName)
                    .put("sourceLabel", candidate.source.label)
                    .put("amountCents", candidate.amountCents ?: JSONObject.NULL)
                    .put("currencyCode", candidate.currencyCode)
                    .put("occurredAtMillis", candidate.occurredAtMillis)
                    .put("reason", candidate.reason)
                    .apply {
                        if (canSendNotificationText) {
                            put("notificationText", NotificationRedactor.redact(candidate.rawNotificationText, redactTransferNames))
                        }
                    })
            }
        })

    /** Reads the encrypted local queues and the user's settings; null when there is nothing to send. */
    fun fromDevice(context: Context): JSONObject? {
        val appContext = context.applicationContext
        val captures = CaptureStore(appContext).readAll()
        val incomeCandidates = IncomeCaptureStore(appContext).readAll()
        if (captures.isEmpty() && incomeCandidates.isEmpty()) return null
        return build(
            captures = captures,
            incomeCandidates = incomeCandidates,
            canSendNotificationText = AiProcessingConsentStore(appContext).isEnabled(),
            redactTransferNames = NotificationPrivacySettingsStore(appContext).shouldRedactPeople(),
        )
    }
}
