package com.finanzas.companion

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "AccountExport")
class AccountExportPlugin : Plugin() {
    @PluginMethod
    fun save(call: PluginCall) {
        val fileName = call.getString("fileName")?.takeIf { it.matches(Regex("[A-Za-z0-9._-]{1,120}")) }
        val mimeType = call.getString("mimeType")?.takeIf { it in ALLOWED_MIME_TYPES }
        val encoded = call.getString("base64")
        if (fileName == null || mimeType == null || encoded.isNullOrBlank()) {
            call.reject("Los datos de exportación no son válidos.")
            return
        }

        try {
            val bytes = Base64.decode(encoded, Base64.DEFAULT)
            if (bytes.isEmpty()) {
                call.reject("El archivo de exportación está vacío.")
                return
            }
            val resolver = context.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
                put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Finanzas")
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
            }
            val collection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                MediaStore.Downloads.EXTERNAL_CONTENT_URI
            } else {
                MediaStore.Files.getContentUri("external")
            }
            val uri = resolver.insert(collection, values)
                ?: throw IllegalStateException("Android no pudo crear el archivo en Descargas.")
            try {
                resolver.openOutputStream(uri)?.use { output -> output.write(bytes) }
                    ?: throw IllegalStateException("Android no pudo escribir el archivo.")
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val completed = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                    resolver.update(uri, completed, null, null)
                }
            } catch (error: Exception) {
                resolver.delete(uri, null, null)
                throw error
            }

            // Saving the file is the primary operation. A user who has disabled app
            // notifications must still receive a successful export, without a false error.
            val notificationShown = showDownloadNotification(context, uri, fileName, mimeType)
            call.resolve(
                JSObject()
                    .put("success", true)
                    .put("fileName", fileName)
                    .put("uri", uri.toString())
                    .put("notificationShown", notificationShown)
            )
        } catch (error: Exception) {
            call.reject(error.message ?: "No se pudo guardar el archivo en Descargas.", error)
        }
    }

    private fun showDownloadNotification(
        context: Context,
        fileUri: android.net.Uri,
        fileName: String,
        mimeType: String,
    ): Boolean {
        return try {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    DOWNLOAD_CHANNEL_ID,
                    "Descargas de Finanzas",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = "Avisos cuando se exportan archivos (copias, informes de Excel o CSV)."
                }
                manager.createNotificationChannel(channel)
            }

            val openFileIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(fileUri, mimeType)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                clipData = ClipData.newRawUri(fileName, fileUri)
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                fileName.hashCode(),
                openFileIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val notification = NotificationCompat.Builder(context, DOWNLOAD_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_finanzas)
                .setContentTitle("Descarga completada")
                .setContentText(fileName)
                .setStyle(NotificationCompat.BigTextStyle().bigText("$fileName se ha guardado en Descargas/Finanzas."))
                .setContentIntent(pendingIntent)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .build()

            val notifications = NotificationManagerCompat.from(context)
            if (!notifications.areNotificationsEnabled()) return false
            notifications.notify(fileName.hashCode(), notification)
            true
        } catch (_: SecurityException) {
            // Android 13+ can block notifications independently of file access.
            false
        } catch (_: Exception) {
            // Never turn a completed export into a failed export because of notification UI.
            false
        }
    }

    private companion object {
        const val DOWNLOAD_CHANNEL_ID = "finanzas_account_downloads"
        val ALLOWED_MIME_TYPES = setOf(
            "application/json",
            "text/csv",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }
}
