package com.finanzas.companion

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BankNotificationAiFallbackTest {
    @Test
    fun acceptsBankTransactionSignalsWithoutCreatingAnAutomaticMovement() {
        assertTrue(BankNotificationAiFallback.shouldForward("BBVA", "Operación realizada de 25,00 EUR"))
        assertTrue(BankNotificationAiFallback.shouldForward("Revolut", "Has recibido una transferencia"))
        assertTrue(BankNotificationAiFallback.shouldForward("BBVA", "Movimiento con tarjeta"))
    }

    @Test
    fun acceptsAmbiguousBankNoticesOnlyForManualReview() {
        assertTrue(BankNotificationAiFallback.shouldForward("BBVA", "Operación realizada de 25,00 EUR"))
    }

    @Test
    fun rejectsOtpMarketingAndFailedOperations() {
        assertFalse(BankNotificationAiFallback.shouldForward("BBVA", "Tu código de verificación es 123456"))
        assertFalse(BankNotificationAiFallback.shouldForward("Revolut", "Promoción exclusiva 10 EUR"))
        assertFalse(BankNotificationAiFallback.shouldForward("BBVA", "Pago rechazado de 12,00 EUR"))
    }

    @Test
    fun rejectsEmptyText() {
        assertFalse(BankNotificationAiFallback.shouldForward("", "  "))
    }
}
