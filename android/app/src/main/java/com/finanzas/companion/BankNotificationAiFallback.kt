package com.finanzas.companion

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Lets the server-side AI inspect bank notices that the local direction/parser
 * rules cannot confidently classify. This never creates a transaction or changes
 * an account balance; the server keeps the result in manual review.
 */
internal object BankNotificationAiFallback {
    private val transactionSignal = Regex(
        """(?i)\b(operaci[oó]n|movimiento|transferencia|bizum|pago|compra|cargo|abono|ingreso|recibido|recibiste|enviado|enviaste|gastado|tarjeta|payment|purchase|transaction|transfer|received|sent|credited|debited|refund|reembolso|devoluci[oó]n)\b"""
    )
    private val moneySignal = Regex(
        """(?i)(?:${CurrencyDetection.TOKEN})\s*\d|\d[\d., ]*\s*(?:${CurrencyDetection.TOKEN})"""
    )
    private val excludedSignal = Regex(
        """(?i)\b(otp|c[oó]digo de verificaci[oó]n|c[oó]digo de acceso|security code|verification code|inicio de sesi[oó]n|login code|publicidad|newsletter|promoci[oó]n|sorteo|oferta exclusiva)\b"""
    )
    private val failedSignal = Regex(
        """(?i)\b(rechazad[oa]|denegad[oa]|cancelad[oa]|fallid[oa]|failed|rejected|declined|cancelled|canceled)\b"""
    )
    private const val CHANNEL_ID = "finanzas-pending-movements"

    fun shouldForward(title: String?, text: String?): Boolean {
        val combined = (title.orEmpty() + "\n" + text.orEmpty()).take(4_000)
        if (combined.isBlank() || excludedSignal.containsMatchIn(combined) ||
            failedSignal.containsMatchIn(combined)
        ) return false
        return transactionSignal.containsMatchIn(combined) || moneySignal.containsMatchIn(combined)
    }

    fun show(context: Context, candidateId: String, sourceLabel: String) {
        if (candidateId.isBlank()) return
        val app = context.applicationContext
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val manager = NotificationManagerCompat.from(app)
        if (!manager.areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val system = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            system.createNotificationChannel(NotificationChannel(
                CHANNEL_ID, "Movimientos pendientes", NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Avisos de movimientos bancarios pendientes de clasificación"
                enableVibration(true)
            })
        }
        val intent = Intent(app, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("finanzas_route", "income-review")
            putExtra("finanzas_item_id", candidateId)
        }
        val pending = PendingIntent.getActivity(
            app, candidateId.hashCode() and 0x7fffffff, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notice = NotificationCompat.Builder(app, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_finanzas)
            .setContentTitle("Movimiento bancario detectado")
            .setContentText("${sourceLabel.ifBlank { "Banco" }} · La IA revisará si es ingreso o gasto")
            .setStyle(NotificationCompat.BigTextStyle().bigText(
                "Finanzas ha recibido un aviso bancario. Se analizará para determinar si corresponde a un ingreso o un gasto. No se ha modificado tu saldo."
            ))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .build()
        manager.notify("pending-ai-$candidateId", (candidateId.hashCode() and 0x7fffffff).coerceAtLeast(1), notice)
    }
}
