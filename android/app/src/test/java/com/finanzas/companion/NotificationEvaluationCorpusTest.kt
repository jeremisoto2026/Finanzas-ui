package com.finanzas.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationEvaluationCorpusTest {
    @Test
    fun evaluatesAllSixtySyntheticCasesAcrossAndroidDirectionAndPaymentParser() {
        val fixture = javaClass.classLoader!!
            .getResourceAsStream("notification-evaluation-corpus.json")
            ?: error("No se encontró el corpus de evaluación de notificaciones.")
        val cases = org.json.JSONArray(fixture.bufferedReader().use { it.readText() })
        assertEquals(64, cases.length())

        for (index in 0 until cases.length()) {
            val item = cases.getJSONObject(index)
            val expected = item.getJSONObject("expected")
            val title = item.getString("title")
            val text = item.getString("text")
            val sourceApp = item.getString("sourceApp")
            val sourceLabel = item.getString("sourceLabel")
            val source = sourceFor(sourceApp, sourceLabel)
            val classification = IncomeNotificationClassifier.classify(title, text)
            val direction = expected.optString("direction", "")

            assertEquals("${item.getString("id")}: decisión Android", expected.getString("androidDecision"), classification.decision.name)

            when (direction) {
                "expense" -> {
                    assertEquals("${item.getString("id")}: una compra no debe entrar en revisión de ingresos", IncomeNoticeDecision.IGNORE, classification.decision)
                    val parsed = NotificationParser.parse(
                        source = source,
                        title = title,
                        text = text,
                        occurredAtMillis = 1_798_000_000_000L
                    )
                    assertNotNull("${item.getString("id")}: parser debe extraer gasto", parsed)
                    assertEquals("${item.getString("id")}: importe", expected.getLong("amountCents"), parsed!!.amountCents)
                    assertEquals("${item.getString("id")}: comercio", expected.getString("merchant"), parsed.merchant)
                    assertEquals("${item.getString("id")}: moneda", expected.getString("currency"), parsed.currencyCode)
                }
                "income" -> {
                    assertTrue("${item.getString("id")}: debe ser candidato de ingreso", classification.decision != IncomeNoticeDecision.IGNORE)
                    assertEquals("${item.getString("id")}: importe", expected.getLong("amountCents"), classification.amountCents)
                    assertEquals("${item.getString("id")}: categoría Android", expected.optString("androidCategory").ifBlank { null }, classification.suggestedCategory)
                    assertEquals("${item.getString("id")}: moneda", expected.getString("currency"), classification.currencyCode)
                }
                else -> {
                    assertEquals("${item.getString("id")}: debe ignorarse", IncomeNoticeDecision.IGNORE, classification.decision)
                    if (expected.optBoolean("skipExpense")) {
                        assertTrue("${item.getString("id")}: retirada de efectivo excluida", IncomeNotificationClassifier.shouldSkipExpense(title, text))
                    } else {
                        assertFalse("${item.getString("id")}: no debe confundirse con retirada", IncomeNotificationClassifier.shouldSkipExpense(title, text))
                        assertNull("${item.getString("id")}: no debe crear gasto", NotificationParser.parse(
                            source = source,
                            title = title,
                            text = text,
                            occurredAtMillis = 1_798_000_000_000L
                        ))
                    }
                }
            }
        }
    }

    private fun sourceFor(sourceApp: String, sourceLabel: String): NotificationSource {
        return when (sourceApp) {
            "bbva" -> NotificationSource.BBVA
            "revolut" -> NotificationSource.REVOLUT
            else -> NotificationSource(
                sourceApp = "android:com.example.${sourceApp}",
                packageName = "com.example.${sourceApp}",
                label = sourceLabel,
                isBank = true
            )
        }
    }
}
