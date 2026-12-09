package com.finanzas.companion

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/**
 * Accesos directos de la app: los que aparecen al mantener pulsado el icono y
 * los botones del widget. Todos abren MainActivity con `finanzas_route`, que la
 * parte web lee con NotificationNavigationStore igual que los avisos. Abrir la
 * app sigue pasando por el bloqueo con huella si está activado.
 */
internal object AppShortcuts {
    const val ROUTE_NEW_EXPENSE = "new-expense"
    const val ROUTE_NEW_INCOME = "new-income"
    const val ROUTE_REVIEW = "review"
    const val ROUTE_VOICE_EXPENSE = "voice-expense"

    fun routeIntent(context: Context, route: String): Intent =
        Intent(context, MainActivity::class.java).apply {
            // A distinct action per route keeps PendingIntents from overwriting each other.
            action = "com.finanzas.companion.OPEN_$route"
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("finanzas_route", route)
        }

    fun routePendingIntent(context: Context, route: String, requestCode: Int): PendingIntent =
        PendingIntent.getActivity(
            context,
            requestCode,
            routeIntent(context, route),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    /** Publica (o actualiza) los accesos del icono. Es barato y seguro repetirlo. */
    fun publish(context: Context) {
        val shortcuts = listOf(
            shortcut(context, ROUTE_NEW_EXPENSE, R.string.shortcut_new_expense,
                R.string.shortcut_new_expense, R.drawable.ic_shortcut_expense, 0),
            shortcut(context, ROUTE_VOICE_EXPENSE, R.string.shortcut_voice,
                R.string.shortcut_voice_long, R.drawable.ic_shortcut_voice, 1),
            shortcut(context, ROUTE_NEW_INCOME, R.string.shortcut_new_income,
                R.string.shortcut_new_income, R.drawable.ic_shortcut_income, 2),
            shortcut(context, ROUTE_REVIEW, R.string.shortcut_review,
                R.string.shortcut_review_long, R.drawable.ic_shortcut_review, 3),
        )
        try {
            ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts)
        } catch (_: Exception) {
            // Some launchers reject shortcuts (rate limits, work profiles): the app works without them.
        }
    }

    /** Ayuda al lanzador a ordenar los accesos según el uso real. */
    fun reportUsed(context: Context, route: String) {
        try {
            ShortcutManagerCompat.reportShortcutUsed(context, route)
        } catch (_: Exception) {
        }
    }

    private fun shortcut(
        context: Context,
        route: String,
        shortLabel: Int,
        longLabel: Int,
        icon: Int,
        rank: Int,
    ): ShortcutInfoCompat =
        ShortcutInfoCompat.Builder(context, route)
            .setShortLabel(context.getString(shortLabel))
            .setLongLabel(context.getString(longLabel))
            .setIcon(IconCompat.createWithResource(context, icon))
            .setRank(rank)
            .setIntent(routeIntent(context, route).setAction(Intent.ACTION_VIEW))
            .build()
}
