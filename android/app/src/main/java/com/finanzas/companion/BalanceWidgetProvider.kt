package com.finanzas.companion

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/**
 * Widget de la pantalla de inicio con el dinero disponible y dos botones:
 * «+» abre directamente un gasto nuevo y el micrófono lo dicta. Tocar el saldo
 * abre Finanzas.
 */
class BalanceWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        widgetIds.forEach { manager.updateAppWidget(it, buildViews(context)) }
    }

    companion object {
        fun refreshAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, BalanceWidgetProvider::class.java))
            ids.forEach { manager.updateAppWidget(it, buildViews(context)) }
        }

        private fun buildViews(context: Context): RemoteViews {
            val store = BalanceWidgetStore(context)
            val amount = store.amount()
            val views = RemoteViews(context.packageName, R.layout.widget_balance)
            // With the app lock on, the home screen must not reveal what the lock protects.
            val locked = AppLockStore.isEnabled(context)
            views.setTextViewText(
                R.id.widget_amount,
                when {
                    locked && amount != null -> context.getString(R.string.widget_locked_amount)
                    else -> amount ?: context.getString(R.string.widget_empty_amount)
                }
            )
            views.setTextViewText(
                R.id.widget_updated,
                when {
                    amount == null -> context.getString(R.string.widget_empty_hint)
                    locked -> context.getString(R.string.widget_locked_hint)
                    else -> store.updated() ?: ""
                }
            )
            val launch = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                context,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_balance_area, pending)
            views.setOnClickPendingIntent(
                R.id.widget_add,
                AppShortcuts.routePendingIntent(context, AppShortcuts.ROUTE_NEW_EXPENSE, 11),
            )
            views.setOnClickPendingIntent(
                R.id.widget_voice,
                AppShortcuts.routePendingIntent(context, AppShortcuts.ROUTE_VOICE_EXPENSE, 12),
            )
            return views
        }
    }
}
