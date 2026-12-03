package com.finanzas.companion

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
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
        val mimeType = call.getString("mimeType")?.takeIf { it in setOf("application/json", "text/csv") }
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
            call.resolve(JSObject().put("success", true).put("fileName", fileName).put("uri", uri.toString()))
        } catch (error: Exception) {
            call.reject(error.message ?: "No se pudo guardar el archivo en Descargas.", error)
        }
    }
}
