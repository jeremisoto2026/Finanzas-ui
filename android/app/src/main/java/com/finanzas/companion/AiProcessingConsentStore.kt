package com.finanzas.companion

import android.content.Context

/** Fail-closed encrypted local mirror of the account's external-AI consent. */
class AiProcessingConsentStore(context: Context) {
    private val encrypted = EncryptedPreferences(
        context = context.applicationContext,
        namespace = "finanzas_ai_processing_consent",
        keyAlias = "finanzas_ai_processing_consent_v1"
    )

    fun setEnabled(enabled: Boolean) {
        encrypted.putString(KEY, if (enabled) "true" else "false")
    }

    fun isEnabled(): Boolean = encrypted.getString(KEY) == "true"

    companion object {
        private const val KEY = "enabled"
    }
}
