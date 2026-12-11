package com.finanzas.companion

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log

/**
 * Helps the user keep bank-notice detection alive while Finanzas is closed.
 * Android offers no API to read or request the manufacturers' "autostart"
 * switch, so this only opens the closest settings screen and always falls
 * back to the app's own details page, which exists on every phone.
 */
internal object BackgroundReliability {
    private const val TAG = "FinanzasNotificationCapture"

    fun isIgnoringBatteryOptimizations(context: Context): Boolean {
        val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
        return runCatching { power.isIgnoringBatteryOptimizations(context.packageName) }.getOrDefault(false)
    }

    /** Returns which screen was opened: "battery_request", "battery_list" or "app_details". */
    fun requestUnrestrictedBattery(activity: Activity): String {
        val requestIntent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
            .setData(Uri.parse("package:${activity.packageName}"))
        if (tryStart(activity, requestIntent)) return "battery_request"
        if (tryStart(activity, Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) return "battery_list"
        openAppDetails(activity)
        return "app_details"
    }

    /** Returns "autostart" when a manufacturer screen opened, otherwise "app_details". */
    fun openAutostartSettings(activity: Activity): String {
        for ((pkg, cls) in autostartComponentsFor(Build.MANUFACTURER)) {
            val intent = Intent().setComponent(ComponentName(pkg, cls))
            if (tryStart(activity, intent)) return "autostart"
        }
        openAppDetails(activity)
        return "app_details"
    }

    fun hasKnownAutostartScreen(manufacturer: String?): Boolean =
        autostartComponentsFor(manufacturer).isNotEmpty()

    private fun openAppDetails(activity: Activity) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(Uri.parse("package:${activity.packageName}"))
        if (!tryStart(activity, intent)) {
            throw IllegalStateException("No se pudieron abrir los ajustes de Finanzas.")
        }
    }

    private fun tryStart(activity: Activity, intent: Intent): Boolean =
        runCatching { activity.startActivity(intent); true }
            .onFailure { Log.i(TAG, "Pantalla de ajustes no disponible: ${intent.component ?: intent.action}.") }
            .getOrDefault(false)
}

/**
 * Known manufacturer screens for the "autostart" switch, newest first. They are
 * not public APIs: each one is only tried and silently skipped when missing.
 */
internal fun autostartComponentsFor(manufacturer: String?): List<Pair<String, String>> {
    val brand = manufacturer.orEmpty().trim().lowercase()
    fun c(pkg: String, cls: String) = pkg to cls
    return when (brand) {
        "xiaomi", "redmi", "poco" -> listOf(
            c("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
        )
        "oppo", "realme", "oneplus" -> listOf(
            c("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"),
            c("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
            c("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
            c("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"),
            c("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity")
        )
        "vivo", "iqoo" -> listOf(
            c("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
            c("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity")
        )
        "huawei", "honor" -> listOf(
            c("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            c("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity")
        )
        "asus" -> listOf(
            c("com.asus.mobilemanager", "com.asus.mobilemanager.entry.FunctionActivity")
        )
        else -> emptyList()
    }
}

/**
 * Counts bank notices that were only captured by the catch-up on reconnection,
 * i.e. they arrived while the phone had Finanzas closed. Stores a number and a
 * timestamp only: no notice text or amounts.
 */
internal class RecoveredNoticesStore(context: Context) {
    private val prefs = context.applicationContext
        .getSharedPreferences("finanzas_recovered_notices", Context.MODE_PRIVATE)

    fun add(count: Int, nowMillis: Long = System.currentTimeMillis()) {
        if (count <= 0) return
        prefs.edit()
            .putInt(KEY_COUNT, (prefs.getInt(KEY_COUNT, 0) + count).coerceAtMost(999))
            .putLong(KEY_LAST, nowMillis)
            .apply()
    }

    fun count(): Int = prefs.getInt(KEY_COUNT, 0)
    fun lastRecoveredAtMillis(): Long = prefs.getLong(KEY_LAST, 0L)
    fun clear() { prefs.edit().clear().apply() }

    private companion object {
        const val KEY_COUNT = "count"
        const val KEY_LAST = "last_recovered_at"
    }
}
