package com.finanzas.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationSyncPayloadTest {
    private val bbva = NotificationSource("bbva", "com.bbva.bbvacontigo", "BBVA", true)

    private val capture = LocalCapture(
        id = "c1",
        merchant = "Mercadona",
        merchantKey = "MERCADONA",
        amountCents = 1250,
        currencyCode = "EUR",
        occurredAtMillis = 1_765_000_000_000,
        accountName = null,
        categorySuggestion = null,
        sources = setOf(bbva),
        notificationKeys = setOf("k1"),
        isPaired = false,
        rawNotificationText = "Compra de 12,50 EUR en MERCADONA. Saldo disponible: 900,00 EUR",
    )

    private val income = LocalIncomeCandidate(
        id = "i1",
        source = bbva,
        amountCents = 2000,
        currencyCode = "EUR",
        occurredAtMillis = 1_765_000_000_000,
        reason = "Bizum recibido",
        notificationKey = "k2",
        suggestedCategory = null,
        classificationConfidence = 0.8,
        rawNotificationText = "Ana García te ha enviado 20,00 EUR",
    )

    @Test
    fun withoutAiConsentNoNotificationTextIsSent() {
        val payload = NotificationSyncPayload.build(listOf(capture), listOf(income), canSendNotificationText = false, redactTransferNames = true)
        assertFalse(payload.getJSONArray("captures").getJSONObject(0).has("notificationText"))
        assertFalse(payload.getJSONArray("incomeCandidates").getJSONObject(0).has("notificationText"))
        assertTrue(payload.getBoolean("redactTransferNames"))
    }

    @Test
    fun withConsentTextIsRedactedBeforeLeavingTheDevice() {
        val payload = NotificationSyncPayload.build(listOf(capture), listOf(income), canSendNotificationText = true, redactTransferNames = true)
        val captureText = payload.getJSONArray("captures").getJSONObject(0).getString("notificationText")
        val incomeText = payload.getJSONArray("incomeCandidates").getJSONObject(0).getString("notificationText")
        assertEquals("Compra de 12,50 EUR en MERCADONA.", captureText)
        assertEquals("[PERSONA] te ha enviado 20,00 EUR", incomeText)
    }

    @Test
    fun payloadKeepsTheContractFieldsTheServerValidates() {
        val payload = NotificationSyncPayload.build(listOf(capture), listOf(income), canSendNotificationText = false, redactTransferNames = false)
        val sentCapture = payload.getJSONArray("captures").getJSONObject(0)
        assertEquals(
            setOf("id", "merchant", "merchantKey", "amountCents", "currencyCode", "occurredAtMillis", "accountName", "categorySuggestion", "sources", "isPaired"),
            sentCapture.keys().asSequence().toSet(),
        )
        val sentIncome = payload.getJSONArray("incomeCandidates").getJSONObject(0)
        assertEquals(
            setOf("id", "sourceApp", "packageName", "sourceLabel", "amountCents", "currencyCode", "occurredAtMillis", "reason"),
            sentIncome.keys().asSequence().toSet(),
        )
        assertFalse(payload.getBoolean("redactTransferNames"))
    }
}
