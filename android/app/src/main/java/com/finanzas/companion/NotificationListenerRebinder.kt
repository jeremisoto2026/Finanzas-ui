package com.finanzas.companion

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.util.Log

/**
 * Some Android skins (for example HyperOS) do not bind the notification
 * listener again after the app is updated, so bank notices stop arriving
 * until the user toggles the permission. Asking for a rebind is harmless when
 * the listener is already connected and does nothing without the permission.
 */
internal object NotificationListenerRebinder {
    private const val TAG = "FinanzasNotificationCapture"

    fun rebindIfAllowed(context: Context) {
        val app = context.applicationContext
        val component = ComponentName(app, NotificationCaptureService::class.java)
        val enabled = Settings.Secure.getString(app.contentResolver, "enabled_notification_listeners")
            .orEmpty()
            .split(":")
            .mapNotNull(ComponentName::unflattenFromString)
            .any { it == component }
        if (!enabled) return
        runCatching { NotificationListenerService.requestRebind(component) }
            .onSuccess { Log.i(TAG, "Se ha pedido a Android volver a conectar la lectura de avisos.") }
            .onFailure { Log.w(TAG, "Android no aceptó volver a conectar la lectura de avisos.", it) }
    }
}

/** Runs once after every update of this app (no extra permission needed). */
class PackageReplacedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        NotificationListenerRebinder.rebindIfAllowed(context)
    }
}
