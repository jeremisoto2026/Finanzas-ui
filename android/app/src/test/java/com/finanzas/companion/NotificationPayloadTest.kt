package com.finanzas.companion

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationPayloadTest {
    @Test
    fun omitsNotificationTextWhenConsentIsMissingOrFalse() {
        val payload = JSONObject()
        includeNotificationTextIfConsented(payload, "Compra en comercio", false)
        assertFalse(payload.has("notificationText"))
    }

    @Test
    fun includesOnlyTheAvailableTextAfterExplicitConsent() {
        val payload = JSONObject()
        includeNotificationTextIfConsented(payload, "Compra en comercio [DATO]", true)
        assertTrue(payload.has("notificationText"))
        assertEquals("Compra en comercio [DATO]", payload.getString("notificationText"))
    }

    @Test
    fun omitsBlankTextEvenWhenConsentIsTrue() {
        val payload = JSONObject()
        includeNotificationTextIfConsented(payload, "  ", true)
        assertFalse(payload.has("notificationText"))
    }
}
