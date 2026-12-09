package com.finanzas.companion

import android.content.Context

internal object AppLockStore {
    private const val PREFS = "finanzas_app_lock"
    private const val KEY_ENABLED = "enabled"

    fun isEnabled(context: Context): Boolean =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_ENABLED, false)

    fun setEnabled(context: Context, enabled: Boolean) {
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ENABLED, enabled)
            .apply()
        // The home-screen widget hides the balance while the lock is on.
        runCatching { BalanceWidgetProvider.refreshAll(context.applicationContext) }
    }
}
