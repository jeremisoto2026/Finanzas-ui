package com.finanzas.companion

import org.json.JSONArray
import org.junit.Assert.assertTrue
import org.junit.Test

class BankNotificationEvaluationTest {
    private data class Actual(
        val direction: String,
        val amountCents: Long?,
        val currency: String?,
        val merchant: String?,
        val category: String?,
        val ignore: Boolean
    )

    private fun sourceFor(sourceApp: String, sourceLabel: String): NotificationSource =
        when (sourceApp) {
            "bbva" -> NotificationSource.BBVA
            "revolut" -> NotificationSource.REVOLUT
            else -> {
                val packagePart = sourceLabel.lowercase().replace(Regex("[^a-z0-9]+"), "")
                    .ifBlank { "bank" }
                NotificationSource(
                    sourceApp = "android:com.test.$packagePart",
                    packageName = "com.test.$packagePart",
                    label = sourceLabel,
                    isBank = true
                )
            }
        }

    private fun classify(item: org.json.JSONObject): Actual {
        val title = item.optString("title")
        val text = item.optString("text")
        val income = IncomeNotificationClassifier.classify(title, text)
        val parsed = NotificationParser.parse(
            source = sourceFor(item.optString("sourceApp"), item.optString("sourceLabel")),
            title = title,
            text = text,
            occurredAtMillis = 1_000L
        )

        if (income.decision != IncomeNoticeDecision.IGNORE) {
            return Actual(
                direction = "income",
                amountCents = income.amountCents,
                currency = "EUR",
                merchant = null,
                category = income.suggestedCategory,
                ignore = false
            )
        }
        if (IncomeNotificationClassifier.shouldSkipExpense(title, text)) {
            return Actual("unknown", null, null, null, null, true)
        }
        if (parsed != null) {
            return Actual(
                direction = "expense",
                amountCents = parsed.amountCents,
                currency = parsed.currencyCode,
                merchant = parsed.merchant,
                category = parsed.categorySuggestion,
                ignore = false
            )
        }
        val foreignCurrency = item.has("requestedCurrency") &&
            item.optString("requestedCurrency") in setOf("USD", "GBP")
        return if (foreignCurrency) {
            Actual("unknown", null, null, null, null, false)
        } else {
            Actual("unknown", null, null, null, null, true)
        }
    }

    @Test
    fun evaluatesTheSameSyntheticBankCorpusAsTheJavaScriptRunner() {
        val input = javaClass.classLoader
            ?.getResourceAsStream("notifications/bank-notification-evaluation.json")
            ?: error("No se encontró el corpus sintético de evaluación bancaria.")
        val corpus = JSONArray(input.bufferedReader().use { it.readText() })
        assertTrue("El corpus debe tener al menos 60 casos", corpus.length() >= 60)

        val failures = mutableListOf<String>()
        val fieldTotals = mutableMapOf<String, Pair<Int, Int>>()

        for (index in 0 until corpus.length()) {
            val item = corpus.getJSONObject(index)
            val actual = classify(item)
            val expected = item.getJSONObject("expected")
            val fields = listOf(
                "direction", "amountCents", "currency", "merchant", "category", "ignore"
            )

            for (field in fields) {
                if (!expected.has(field)) continue
                val expectedValue = expected.opt(field)
                val actualValue: Any? = when (field) {
                    "direction" -> actual.direction
                    "amountCents" -> actual.amountCents
                    "currency" -> actual.currency
                    "merchant" -> actual.merchant
                    "category" -> actual.category
                    "ignore" -> actual.ignore
                    else -> null
                }
                val current = fieldTotals[field] ?: (0 to 0)
                val total = current.second + 1
                val correct = current.first + if (actualValue == expectedValue) 1 else 0
                fieldTotals[field] = correct to total
                if (actualValue != expectedValue) {
                    failures += "\${item.optString("id")}.$field expected=$expectedValue actual=$actualValue"
                }
            }
        }

        val report = fieldTotals.entries.joinToString("\n") { (field, values) ->
            val rate = if (values.second == 0) 0.0 else values.first.toDouble() / values.second
            "$field: \${values.first}/\${values.second} (\${String.format("%.1f", rate * 100)}%)"
        }
        assertTrue("Errores en corpus Kotlin:\n$report\n\${failures.joinToString("\n")}", failures.isEmpty())
    }
}
