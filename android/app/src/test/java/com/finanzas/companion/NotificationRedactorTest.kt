package com.finanzas.companion

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Test

class NotificationRedactorTest {
    @Test
    fun merchantNormalizationUsesTheSharedCrossPlatformCorpus() {
        val input = javaClass.classLoader
            ?.getResourceAsStream("notifications/merchant-normalization.json")
            ?: error("No se encontró el corpus compartido de comercios.")
        val fixtures = JSONArray(input.bufferedReader().use { it.readText() })

        for (index in 0 until fixtures.length()) {
            val item = fixtures.getJSONObject(index)
            assertEquals(
                "Clave de comercio $index",
                item.getString("expected"),
                NotificationParser.normalizeMerchantKey(item.getString("input"))
            )
        }
    }

    @Test
    fun redactsTheSharedNotificationFixturesInTheSameWayAsTheServer() {
        val input = javaClass.classLoader
            ?.getResourceAsStream("notifications/notification-redaction.json")
            ?: error("No se encontró el corpus compartido de redacción.")
        val fixtures = JSONArray(input.bufferedReader().use { it.readText() })

        for (index in 0 until fixtures.length()) {
            val item = fixtures.getJSONObject(index)
            val actual = NotificationRedactor.redact(
                item.getString("input"),
                item.optBoolean("redactPeople", true)
            )
            assertEquals(
                "Caso de redacción $index",
                item.getString("expected"),
                actual
            )
        }
    }
}
