package com.finanzas.companion

import android.content.Context

/** Texto del widget de saldo, cifrado en el dispositivo. Se borra al cerrar sesión. */
class BalanceWidgetStore(context: Context) {
    private val encrypted = EncryptedPreferences(
        context = context.applicationContext,
        namespace = "finanzas_balance_widget",
        keyAlias = "finanzas_balance_widget_v1"
    )

    fun save(amountText: String, updatedText: String) {
        encrypted.putString(KEY_AMOUNT, amountText.take(40))
        encrypted.putString(KEY_UPDATED, updatedText.take(60))
    }

    fun amount(): String? = encrypted.getString(KEY_AMOUNT)

    fun updated(): String? = encrypted.getString(KEY_UPDATED)

    fun clear() = encrypted.clear()

    companion object {
        private const val KEY_AMOUNT = "amount"
        private const val KEY_UPDATED = "updated"
    }
}
