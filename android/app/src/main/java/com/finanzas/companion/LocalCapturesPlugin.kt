package com.finanzas.companion

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

@CapacitorPlugin(name = "LocalCaptures")
class LocalCapturesPlugin : Plugin() {
    private val captureStore: CaptureStore by lazy {
        CaptureStore(getContext().applicationContext)
    }
    private val incomeCaptureStore: IncomeCaptureStore by lazy {
        IncomeCaptureStore(getContext().applicationContext)
    }
    private val authRepository: SupabaseAuthRepository by lazy {
        SupabaseAuthRepository(getContext().applicationContext)
    }

    override fun load() {
        CaptureEvents.onChanged = {
            notifyListeners(
                "capturesChanged",
                JSObject().apply { put("updated", true) }
            )
        }
    }

    override fun handleOnDestroy() {
        CaptureEvents.onChanged = null
        super.handleOnDestroy()
    }

    @PluginMethod
    fun getCaptureState(call: PluginCall) {
        try {
            val context = getContext()
            val enabledListeners = Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            ).orEmpty()

            val permissionEnabled = enabledListeners
                .split(":")
                .mapNotNull(ComponentName::unflattenFromString)
                .any { it.packageName == context.packageName }

            val rows = JSArray()
            captureStore.readAll().forEach { capture ->
                val sources = JSArray()
                val sourceApps = JSArray()
                val sourceDetails = JSArray()
                capture.sources.sortedBy { it.sourceApp }.forEach { source ->
                    sources.put(source.label)
                    sourceApps.put(source.sourceApp)
                    sourceDetails.put(JSObject().apply {
                        put("sourceApp", source.sourceApp)
                        put("packageName", source.packageName)
                        put("label", source.label)
                        put("isWallet", source.isWallet)
                    })
                }

                val row = JSObject().apply {
                    put("id", capture.id)
                    put("merchant", capture.merchant)
                    put("amountCents", capture.amountCents)
                    put("currencyCode", capture.currencyCode)
                    put("occurredAtMillis", capture.occurredAtMillis)
                    put("accountName", capture.accountName ?: JSONObject.NULL)
                    put("categorySuggestion", capture.categorySuggestion ?: JSONObject.NULL)
                    put("sources", sources)
                    put("sourceApps", sourceApps)
                    put("sourceDetails", sourceDetails)
                    put("isPaired", capture.isPaired)
                }
                rows.put(row)
            }

            val incomeRows = JSArray()
            incomeCaptureStore.readAll().forEach { candidate ->
                incomeRows.put(JSObject().apply {
                    put("id", candidate.id)
                    put("sourceApp", candidate.source.sourceApp)
                    put("sourceLabel", candidate.source.label)
                    put("packageName", candidate.source.packageName)
                    put("amountCents", candidate.amountCents ?: JSONObject.NULL)
                    put("currencyCode", candidate.currencyCode)
                    put("occurredAtMillis", candidate.occurredAtMillis)
                    put("reason", candidate.reason)
                    put("suggestedCategory", candidate.suggestedCategory ?: JSONObject.NULL)
                    put("classificationConfidence", candidate.classificationConfidence)
                })
            }

            val result = JSObject().apply {
                put("available", true)
                put("permissionEnabled", permissionEnabled)
                put("captures", rows)
                put("incomeCandidates", incomeRows)
                put("syncEnabled", true)
            }
            call.resolve(result)
        } catch (error: Exception) {
            call.reject("No se pudieron leer las capturas locales.", error)
        }
    }

    @PluginMethod
    fun signInWithGoogle(call: PluginCall) {
        val activity = getActivity()
        val credentialManager = CredentialManager.create(activity)

        // One-time nonce: Google signs its SHA-256 into the ID token and Supabase checks the
        // raw value, so a captured token cannot be replayed in another sign-in.
        val rawNonce = ByteArray(32).also { SecureRandom().nextBytes(it) }
            .let { Base64.getUrlEncoder().withoutPadding().encodeToString(it) }
        val hashedNonce = MessageDigest.getInstance("SHA-256")
            .digest(rawNonce.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }

        CoroutineScope(SupervisorJob() + Dispatchers.Main).launch {
            try {
                val result = try {
                    // Preferred Credential Manager bottom-sheet flow. Include all device
                    // accounts so a first-time user can select an account.
                    val googleOption = GetGoogleIdOption.Builder()
                        .setFilterByAuthorizedAccounts(false)
                        .setServerClientId(BuildConfig.GOOGLE_WEB_CLIENT_ID)
                        .setNonce(hashedNonce)
                        .build()
                    val request = GetCredentialRequest.Builder()
                        .addCredentialOption(googleOption)
                        .build()
                    credentialManager.getCredential(context = activity, request = request)
                } catch (_: NoCredentialException) {
                    // Some devices/accounts cannot complete the bottom-sheet flow. Google's
                    // documented button flow is a separate Credential Manager request.
                    val buttonOption = GetSignInWithGoogleOption.Builder(
                        BuildConfig.GOOGLE_WEB_CLIENT_ID
                    ).setNonce(hashedNonce).build()
                    val buttonRequest = GetCredentialRequest.Builder()
                        .addCredentialOption(buttonOption)
                        .build()
                    credentialManager.getCredential(context = activity, request = buttonRequest)
                }

                val credential = result.credential
                if (credential !is CustomCredential ||
                    credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                ) {
                    call.reject("Google no devolvió una credencial de inicio de sesión válida.")
                    return@launch
                }

                val googleCredential = GoogleIdTokenCredential.createFrom(credential.data)
                val idToken = googleCredential.idToken
                if (idToken.isBlank()) {
                    call.reject("Google devolvió un token vacío.")
                    return@launch
                }
                // The ID token is passed directly to Supabase Auth and is never logged or stored.
                call.resolve(JSObject().apply {
                    put("idToken", idToken)
                    put("nonce", rawNonce)
                })
            } catch (error: GetCredentialCancellationException) {
                // Do not automatically retry after an explicit user cancellation.
                call.reject("Se canceló el inicio de sesión con Google. Puedes intentarlo de nuevo.", error)
            } catch (error: NoCredentialException) {
                call.reject(
                    "Google no encontró una cuenta disponible para esta aplicación. Comprueba que los Servicios de Google Play estén actualizados e inténtalo de nuevo.",
                    error
                )
            } catch (error: Exception) {
                // Never expose raw platform exception text or credential/token data to the UI.
                call.reject("No se pudo iniciar sesión con Google. Comprueba tu conexión y vuelve a intentarlo.", error)
            }
        }
    }

    /**
     * Returns the same request body the background worker sends (task 7.11), so the in-app
     * synchronisation never sends a different format, text or consent state.
     */
    @PluginMethod
    fun getSyncPayload(call: PluginCall) {
        try {
            val payload = NotificationSyncPayload.fromDevice(getContext())
            call.resolve(JSObject().apply {
                put("hasPending", payload != null)
                put("payload", if (payload == null) JSObject() else JSObject(payload.toString()))
            })
        } catch (error: Exception) {
            call.reject("No se pudieron preparar las capturas para sincronizar.", error)
        }
    }

    @PluginMethod
    fun setAiProcessingConsent(call: PluginCall) {
        try {
            AiProcessingConsentStore(getContext().applicationContext)
                .setEnabled(call.getBoolean("enabled") == true)
            CaptureSyncScheduler.enqueue(getContext().applicationContext)
            call.resolve(JSObject().apply { put("success", true) })
        } catch (error: Exception) {
            call.reject("No se pudo actualizar el consentimiento local de IA.", error)
        }
    }

    @PluginMethod
    fun getNotificationPrivacySettings(call: PluginCall) {
        try {
            val enabled = NotificationPrivacySettingsStore(getContext().applicationContext).shouldRedactPeople()
            call.resolve(JSObject().apply { put("redactTransferNames", enabled) })
        } catch (error: Exception) {
            call.reject("No se pudieron leer los ajustes de privacidad de notificaciones.", error)
        }
    }

    @PluginMethod
    fun setRedactTransferNames(call: PluginCall) {
        try {
            NotificationPrivacySettingsStore(getContext().applicationContext)
                .setRedactPeople(call.getBoolean("enabled") != false)
            call.resolve(JSObject().apply { put("success", true) })
        } catch (error: Exception) {
            call.reject("No se pudo actualizar la anonimización de nombres.", error)
        }
    }

    @PluginMethod
    fun updateAuthSession(call: PluginCall) {
        try {
            authRepository.persistSession(
                userId = call.getString("userId").orEmpty(),
                email = call.getString("email").orEmpty(),
                accessToken = call.getString("accessToken").orEmpty(),
                refreshToken = call.getString("refreshToken").orEmpty(),
                expiresAtMillis = call.getLong("expiresAtMillis") ?: 0L
            )
            CaptureSyncScheduler.enqueue(getContext().applicationContext)
            call.resolve(JSObject().apply { put("success", true) })
        } catch (error: Exception) {
            call.reject("No se pudo preparar la sincronización segura.", error)
        }
    }

    @PluginMethod
    fun clearAuthSession(call: PluginCall) {
        try {
            authRepository.signOut()
            CaptureSyncScheduler.cancel(getContext().applicationContext)
            call.resolve(JSObject().apply { put("success", true) })
        } catch (error: Exception) {
            call.reject("No se pudo cerrar la sesión nativa.", error)
        }
    }

    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        try {
            getActivity().startActivity(
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            )
            call.resolve()
        } catch (error: Exception) {
            call.reject("No se pudieron abrir los ajustes de notificaciones.", error)
        }
    }

    @PluginMethod
    fun openAppNotificationSettings(call: PluginCall) {
        try {
            val context = getContext()
            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            }
            getActivity().startActivity(intent)
            call.resolve()
        } catch (error: Exception) {
            call.reject("No se pudieron abrir los ajustes de notificaciones de Finanzas.", error)
        }
    }

    @PluginMethod
    fun getBackgroundReliability(call: PluginCall) {
        try {
            val context = getContext()
            val recovered = RecoveredNoticesStore(context)
            call.resolve(JSObject().apply {
                put("notificationAccess", isNotificationListenerEnabled())
                put("batteryUnrestricted", BackgroundReliability.isIgnoringBatteryOptimizations(context))
                put("manufacturer", android.os.Build.MANUFACTURER.orEmpty())
                put("knownAutostartScreen", BackgroundReliability.hasKnownAutostartScreen(android.os.Build.MANUFACTURER))
                put("recoveredCount", recovered.count())
                put("lastRecoveredAtMillis", recovered.lastRecoveredAtMillis())
            })
        } catch (error: Exception) {
            call.reject("No se pudo comprobar la detección en segundo plano.", error)
        }
    }

    @PluginMethod
    fun requestUnrestrictedBattery(call: PluginCall) {
        try {
            val opened = BackgroundReliability.requestUnrestrictedBattery(getActivity())
            call.resolve(JSObject().apply { put("opened", opened) })
        } catch (error: Exception) {
            call.reject("No se pudieron abrir los ajustes de batería.", error)
        }
    }

    @PluginMethod
    fun openAutostartSettings(call: PluginCall) {
        try {
            val opened = BackgroundReliability.openAutostartSettings(getActivity())
            call.resolve(JSObject().apply { put("opened", opened) })
        } catch (error: Exception) {
            call.reject("No se pudieron abrir los ajustes de inicio automático.", error)
        }
    }

    @PluginMethod
    fun clearRecoveredNotices(call: PluginCall) {
        try {
            RecoveredNoticesStore(getContext()).clear()
            call.resolve()
        } catch (error: Exception) {
            call.reject("No se pudo cerrar el aviso.", error)
        }
    }

    private fun isNotificationListenerEnabled(): Boolean {
        val context = getContext()
        return Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
            .orEmpty()
            .split(":")
            .mapNotNull(ComponentName::unflattenFromString)
            .any { it.packageName == context.packageName }
    }

    @PluginMethod
    fun consumePendingNavigation(call: PluginCall) {
        try {
            val payload = NotificationNavigationStore.consume(getContext())
            call.resolve(JSObject().apply {
                put("navigation", payload ?: JSONObject.NULL)
            })
        } catch (error: Exception) {
            call.reject("No se pudo recuperar la navegación de la notificación.", error)
        }
    }

    @PluginMethod
    fun showRegisteredExpenses(call: PluginCall) {
        try {
            val expenses = call.getArray("expenses")
            var processed = 0
            if (expenses != null) {
                for (index in 0 until expenses.length()) {
                    val expense = expenses.optJSONObject(index) ?: continue
                    ExpenseRegisteredNotifier.show(getContext().applicationContext, expense)
                    processed += 1
                }
            }
            call.resolve(JSObject().apply { put("processed", processed) })
        } catch (error: Exception) {
            call.reject("No se pudieron mostrar las confirmaciones de gastos.", error)
        }
    }

    @PluginMethod
    fun clearCaptures(call: PluginCall) {
        try {
            captureStore.clear()
            incomeCaptureStore.clear()
            call.resolve(JSObject().apply { put("success", true) })
        } catch (error: Exception) {
            call.reject("No se pudieron borrar las capturas locales.", error)
        }
    }
}
