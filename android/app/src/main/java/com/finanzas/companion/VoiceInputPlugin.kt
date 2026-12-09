package com.finanzas.companion

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Dictado con el reconocedor de voz del sistema (la ventana de «Habla ahora»).
 * No pide permiso de micrófono a Finanzas: lo gestiona el propio reconocedor.
 * Se pide el modo sin conexión cuando el móvil lo admite; si no, el
 * reconocedor del sistema puede enviar el audio a su servicio. Solo vuelve el
 * texto; la frase se interpreta después dentro de la app.
 */
@CapacitorPlugin(name = "VoiceInput")
class VoiceInputPlugin : Plugin() {
    @PluginMethod
    fun listen(call: PluginCall) {
        val prompt = call.getString("prompt")?.take(80) ?: "Di tus gastos"
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "es-ES")
            putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        }
        try {
            startActivityForResult(call, intent, "onSpeechResult")
        } catch (_: ActivityNotFoundException) {
            call.reject("Este móvil no tiene reconocimiento de voz. Escribe los gastos en el cuadro.", "UNAVAILABLE")
        } catch (_: Exception) {
            call.reject("No se pudo abrir el dictado. Prueba otra vez.", "FAILED")
        }
    }

    @ActivityCallback
    private fun onSpeechResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK) {
            call.reject("Dictado cancelado.", "CANCELLED")
            return
        }
        val matches = result.data
            ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            .orEmpty()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
        if (matches.isEmpty()) {
            call.reject("No se entendió nada. Prueba a hablar más cerca del móvil.", "EMPTY")
            return
        }
        val alternatives = JSArray()
        matches.forEach { alternatives.put(it) }
        call.resolve(JSObject().put("text", matches.first()).put("alternatives", alternatives))
    }
}
