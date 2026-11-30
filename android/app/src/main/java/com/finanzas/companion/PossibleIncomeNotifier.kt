package com.finanzas.companion

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.text.NumberFormat
import java.util.Locale

/** Alerts for locally captured movements; confirmation remains manual in Compras pendientes. */
internal object PossibleIncomeNotifier {
    private const val CHANNEL_ID = "finanzas-pending-movements"

    fun show(context: Context, candidateId: String, sourceLabel: String, amountCents: Long?) {
        showPending(context, candidateId, sourceLabel, amountCents, isExpense = false)
    }

    fun showExpense(context: Context, captureId: String, sourceLabel: String, amountCents: Long) {
        showPending(context, captureId, sourceLabel, amountCents, isExpense = true)
    }

    private fun showPending(
        context: Context,
        itemId: String,
        sourceLabel: String,
        amountCents: Long?,
        isExpense: Boolean
    ) {
        val appContext = context.applicationContext
        val movementType = if (isExpense) "gasto" else "ingreso"
        if (itemId.isBlank()) {
            Log.w(TAG, "No se mostró el aviso: identificador vacío ($movementType).")
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(appContext, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            Log.w(TAG, "No se mostró el aviso de $movementType: falta POST_NOTIFICATIONS.")
            return
        }
        val manager = NotificationManagerCompat.from(appContext)
        if (!manager.areNotificationsEnabled()) {
            Log.w(TAG, "No se mostró el aviso de $movementType: notificaciones de la aplicación desactivadas.")
            return
        }
        createChannel(appContext)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = appContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (channel.getNotificationChannel(CHANNEL_ID)?.importance == NotificationManager.IMPORTANCE_NONE) {
                Log.w(TAG, "No se mostró el aviso de $movementType: canal bloqueado por Android.")
                return
            }
        }

        val amountText = amountCents?.takeIf { it > 0L }?.let {
            NumberFormat.getNumberInstance(Locale.forLanguageTag("es-ES")).apply {
                minimumFractionDigits = 2
                maximumFractionDigits = 2
                isGroupingUsed = true
            }.format(it / 100.0) + " €"
        }
        val label = sourceLabel.ifBlank { "Banco" }
        val title = if (isExpense) "Posible gasto detectado" else "Posible ingreso detectado"
        val compactText = listOfNotNull(label, amountText).joinToString(" · ")
        val expandedText = buildString {
            append(label)
            if (amountText != null) append("\nImporte: $amountText")
            append("\nAbre Finanzas para revisar y confirmar. No se ha modificado tu saldo.")
        }
        val openAppIntent = Intent(appContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            // Both types are reviewed in the same manual pending-movements screen.
            putExtra("finanzas_route", "income-review")
            putExtra("finanzas_item_id", itemId)
        }
        val pendingIntent = PendingIntent.getActivity(
            appContext, itemId.hashCode() and 0x7fffffff, openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(appContext, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_finanzas)
            .setColor(Color.rgb(24, 184, 135))
            .setSubText("Finanzas")
            .setContentTitle(title)
            .setContentText(compactText)
            .setStyle(NotificationCompat.BigTextStyle().bigText(expandedText))
            .setContentIntent(pendingIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true)
            .setShowWhen(true)
            .build()

        val notificationId = (itemId.hashCode() and 0x7fffffff).coerceAtLeast(1)
        try {
            manager.notify("pending-$itemId", notificationId, notification)
            Log.i(TAG, "Aviso de $movementType enviado a Android (id=$itemId).")
        } catch (error: SecurityException) {
            Log.e(TAG, "Android rechazó el aviso de $movementType.", error)
        } catch (error: Exception) {
            Log.e(TAG, "No se pudo publicar el aviso de $movementType.", error)
        }
    }

    private fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.createNotificationChannel(NotificationChannel(
            CHANNEL_ID, "Movimientos pendientes", NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "Avisos de posibles ingresos y gastos que esperan revisión manual"
            enableVibration(true)
            setShowBadge(true)
            lockscreenVisibility = NotificationCompat.VISIBILITY_PRIVATE
        })
    }

    private const val TAG = "FinanzasPendingNotice"
}
