package com.finanzas.companion

import android.content.Context

/** Encrypted local preference for masking clear transfer counterparties. Defaults to enabled. */
class NotificationPrivacySettingsStore(context: Context) {
    private val encrypted = EncryptedPreferences(
        context = context.applicationContext,
        namespace = "finanzas_notification_privacy",
        keyAlias = "finanzas_notification_privacy_v1"
    )

    fun shouldRedactPeople(): Boolean =
        encrypted.getString(KEY_REDACT_PEOPLE)?.toBooleanStrictOrNull() ?: true

    fun setRedactPeople(enabled: Boolean) {
        encrypted.putString(KEY_REDACT_PEOPLE, enabled.toString())
    }

    companion object {
        private const val KEY_REDACT_PEOPLE = "redact_transfer_people"
    }
}
