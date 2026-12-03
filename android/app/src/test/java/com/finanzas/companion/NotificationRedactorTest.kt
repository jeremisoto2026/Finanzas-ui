package com.finanzas.companion

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationRedactorTest {
    @Test
    fun usesTheSharedNotificationRedactionCorpus() {
        val fixture = javaClass.classLoader?.getResourceAsStream("notification-redaction-cases.json")
            ?: sequenceOf(
                java.io.File("tests/fixtures/notification-redaction-cases.json"),
                java.io.File("../tests/fixtures/notification-redaction-cases.json"),
                java.io.File("../../tests/fixtures/notification-redaction-cases.json")
            ).firstOrNull { it.isFile }?.inputStream()
            ?: error("No se encontró el corpus compartido de redacción.")
        val cases = org.json.JSONArray(fixture.bufferedReader().use { it.readText() })
        for (index in 0 until cases.length()) {
            val item = cases.getJSONObject(index)
            val output = NotificationRedactor.redact(
                item.getString("input"),
                item.optBoolean("redactPeople", true)
            )
            val mustContain = item.getJSONArray("mustContain")
            for (checkIndex in 0 until mustContain.length()) {
                assertTrue(output.contains(mustContain.getString(checkIndex)))
            }
            val mustNotContain = item.getJSONArray("mustNotContain")
            for (checkIndex in 0 until mustNotContain.length()) {
                assertFalse(output.contains(mustNotContain.getString(checkIndex)))
            }
        }
    }

    @Test
    fun redactsAccountCardPhoneEmailAndLongDigitSequences() {
        val input = "Compra 12,50 EUR. IBAN ES9121000418450200051332. Tarjeta 4111 1111 1111 1111. Tel +34 612 345 678. user@example.com. Ref 1234567890"
        val output = NotificationRedactor.redact(input)
        assertTrue(output.contains("[CUENTA]"))
        assertTrue(output.contains("[TARJETA]"))
        assertTrue(output.contains("[TELÉFONO]"))
        assertTrue(output.contains("[EMAIL]"))
        assertFalse(output.contains("ES9121000418450200051332"))
        assertFalse(output.contains("4111 1111 1111 1111"))
        assertFalse(output.contains("612 345 678"))
        assertFalse(output.contains("1234567890"))
        assertTrue(output.contains("12,50 EUR"))
    }

    @Test
    fun removesBalanceLinesAndMasksTransferCounterparty() {
        val output = NotificationRedactor.redact("Ana te ha enviado 25,00 EUR por Bizum\nSaldo disponible: 425,00 EUR")
        assertTrue(output.contains("[PERSONA]"))
        assertFalse(output.contains("Ana"))
        assertFalse(output.contains("Saldo disponible"))
        assertTrue(output.contains("25,00 EUR"))
    }

    @Test
    fun canPreserveNamesWhenUserDisablesNameRedaction() {
        val output = NotificationRedactor.redact(
            "Ana te ha enviado 25,00 EUR por Bizum",
            redactPeople = false
        )
        assertTrue(output.contains("Ana"))
        assertTrue(output.contains("te ha enviado"))
        assertTrue(output.contains("25,00 EUR"))
    }

    @Test
    fun keepsDirectionVerbsWhenMaskingPeople() {
        val output = NotificationRedactor.redact("Has enviado un Bizum a Juan Pérez de 10,00 EUR")
        assertTrue(output.contains("Has enviado"))
        assertTrue(output.contains("[PERSONA]"))
        assertTrue(output.contains("10,00 EUR"))
        assertFalse(output.contains("Juan"))
    }
}
