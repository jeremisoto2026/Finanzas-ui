package com.finanzas.companion

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class NotificationCaptureSyncWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {
    private fun hasAiProcessingConsent(token: String, userId: String): Boolean {
        val encodedUserId = URLEncoder.encode(userId, "UTF-8")
        val connection = (URL(
            BuildConfig.SUPABASE_URL.trimEnd('/') +
                "/rest/v1/profiles?select=ai_processing_consent&id=eq." + encodedUserId
        ).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 5_000
            readTimeout = 5_000
            setRequestProperty("apikey", BuildConfig.SUPABASE_PUBLISHABLE_KEY)
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Accept", "application/json")
        }
        return try {
            if (connection.responseCode !in 200..299) return false
            val body = connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
            val rows = JSONArray(body)
            rows.optJSONObject(0)?.optBoolean("ai_processing_consent", false) == true
        } catch (_: Exception) {
            false
        } finally {
            connection.disconnect()
        }
    }

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            val captures = CaptureStore(applicationContext).readAll()
            val incomeCandidates = IncomeCaptureStore(applicationContext).readAll()
            if (captures.isEmpty() && incomeCandidates.isEmpty()) return@withContext Result.success()

            val authRepository = SupabaseAuthRepository(applicationContext)
            val token = authRepository.validAccessTokenForFutureSync()
                ?: return@withContext Result.success()
            val userId = authRepository.currentUser()?.id
                ?: return@withContext Result.success()
            // If consent cannot be confirmed, the raw notification text is omitted from the payload.
            val aiConsent = hasAiProcessingConsent(token, userId)
            val redactPeople = NotificationRedactor.shouldRedactPeople(applicationContext)

            val payload = JSONObject()
                .put("redactPersonNames", redactPeople)
                .put("captures", JSONArray().apply {
                captures.forEach { capture ->
                    val captureJson = JSONObject()
                        .put("id", capture.id)
                        .put("merchant", capture.merchant)
                        .put("merchantKey", capture.merchantKey)
                        .put("amountCents", capture.amountCents)
                        .put("currencyCode", capture.currencyCode)
                        .put("occurredAtMillis", capture.occurredAtMillis)
                        .put("accountName", capture.accountName ?: JSONObject.NULL)
                        .put("categorySuggestion", capture.categorySuggestion ?: JSONObject.NULL)
                        .put("sources", JSONArray().apply {
                            capture.sources.sortedBy { it.sourceApp }.forEach { source ->
                                put(JSONObject()
                                    .put("sourceApp", source.sourceApp)
                                    .put("packageName", source.packageName)
                                    .put("label", source.label)
                                    .put("isBank", source.isBank))
                            }
                        })
                        .put("isPaired", capture.isPaired)
                    if (aiConsent && capture.rawNotificationText.isNotBlank()) {
                        captureJson.put("notificationText", capture.rawNotificationText)
                    }
                    put(captureJson)
                }})
                .put("incomeCandidates", JSONArray().apply {
                    incomeCandidates.forEach { candidate ->
                        val candidateJson = JSONObject()
                            .put("id", candidate.id)
                            .put("sourceApp", candidate.source.sourceApp)
                            .put("packageName", candidate.source.packageName)
                            .put("sourceLabel", candidate.source.label)
                            .put("amountCents", candidate.amountCents ?: JSONObject.NULL)
                            .put("currencyCode", candidate.currencyCode)
                            .put("occurredAtMillis", candidate.occurredAtMillis)
                            .put("reason", candidate.reason)
                        if (aiConsent && candidate.rawNotificationText.isNotBlank()) {
                            candidateJson.put("notificationText", candidate.rawNotificationText)
                        }
                        put(candidateJson)
                    }
                })

            val connection = (URL(BuildConfig.SUPABASE_URL.trimEnd('/') +
                "/functions/v1/notification-capture-sync").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 20_000
                readTimeout = 30_000
                doOutput = true
                setRequestProperty("apikey", BuildConfig.SUPABASE_PUBLISHABLE_KEY)
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }

            try {
                connection.outputStream.use { stream ->
                    stream.write(payload.toString().toByteArray(Charsets.UTF_8))
                }
                val status = connection.responseCode
                val responseStream = if (status in 200..299) connection.inputStream else connection.errorStream
                val responseBody = responseStream?.use { it.readBytes().toString(Charsets.UTF_8) }.orEmpty()

                when {
                    status in 200..299 -> {
                        val response = runCatching { JSONObject(responseBody) }.getOrNull()
                        val registeredExpenses = response?.optJSONArray("registeredExpenses")
                        if (registeredExpenses != null) {
                            for (index in 0 until registeredExpenses.length()) {
                                val expense = registeredExpenses.optJSONObject(index) ?: continue
                                ExpenseRegisteredNotifier.show(applicationContext, expense)
                            }
                        }
                        Result.success()
                    }
                    status == 408 || status == 429 || status >= 500 -> Result.retry()
                    else -> {
                        android.util.Log.w(
                            "FinanzasCaptureSync",
                            "La sincronización fue rechazada (HTTP $status)."
                        )
                        Result.failure()
                    }
                }
            } finally {
                connection.disconnect()
            }
        } catch (error: Exception) {
            android.util.Log.w(
                "FinanzasCaptureSync",
                "La sincronización en segundo plano se reintentará.",
                error
            )
            Result.retry()
        }
    }
}

object CaptureSyncScheduler {
    const val WORK_NAME = "finanzas-notification-capture-sync"

    fun enqueue(context: Context) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val request = OneTimeWorkRequestBuilder<NotificationCaptureSyncWorker>()
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
            WORK_NAME,
            ExistingWorkPolicy.APPEND_OR_REPLACE,
            request
        )
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context.applicationContext).cancelUniqueWork(WORK_NAME)
    }
}
