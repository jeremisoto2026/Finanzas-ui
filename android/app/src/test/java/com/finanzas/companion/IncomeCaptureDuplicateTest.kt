package com.finanzas.companion

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IncomeCaptureDuplicateTest {
    private val window = 2 * 60 * 1000L
    private val earlier = LocalIncomeCandidate(
        id = "income-1",
        source = NotificationSource.BBVA,
        amountCents = 2401L,
        currencyCode = "EUR",
        occurredAtMillis = 1795033320000L,
        reason = "Posible entrada de dinero: confirmar origen",
        notificationKey = "com.bbva:0|com.bbva|1|null|10123",
        suggestedCategory = null,
        classificationConfidence = 0.0,
        rawNotificationText = "BBVA\nHas recibido una transferencia de 24,01 €"
    )

    @Test
    fun newIncomeWithReusedBankNotificationKeyIsNotDiscarded() {
        val oneDayLater = earlier.occurredAtMillis + 24 * 60 * 60 * 1000L
        assertFalse(isSameIncomeNotice(
            earlier, NotificationSource.BBVA.sourceApp, 1000L, oneDayLater,
            earlier.notificationKey, "BBVA\nHas recibido una transferencia de 10,00 €", window
        ))
    }

    @Test
    fun sameIncomeWithDifferentTextAndReusedKeyLaterIsNotDiscarded() {
        val oneDayLater = earlier.occurredAtMillis + 24 * 60 * 60 * 1000L
        assertFalse(isSameIncomeNotice(
            earlier, NotificationSource.BBVA.sourceApp, 2401L, oneDayLater,
            earlier.notificationKey, "BBVA\nBizum recibido de 24,01 €", window
        ))
    }

    @Test
    fun revolutTransferFromAPersonIsAPossibleIncome() {
        val result = IncomeNotificationClassifier.classify("Jose S.G.", "Te ha enviado 1 €")
        assertTrue(result.decision == IncomeNoticeDecision.NEEDS_REVIEW)
        assertTrue(result.amountCents == 100L)
    }

    @Test
    fun identicalRevolutTransferDaysLaterIsNotDiscarded() {
        val firstTest = earlier.copy(
            source = NotificationSource.REVOLUT,
            amountCents = 100L,
            notificationKey = "com.revolut.revolut:0|com.revolut.revolut|7|transfer|10456",
            rawNotificationText = "Jose S.G.\nTe ha enviado 1 €"
        )
        val twoDaysLater = firstTest.occurredAtMillis + 2 * 24 * 60 * 60 * 1000L
        assertFalse(isSameIncomeNotice(
            firstTest, NotificationSource.REVOLUT.sourceApp, 100L, twoDaysLater,
            firstTest.notificationKey, firstTest.rawNotificationText, window
        ))
    }

    @Test
    fun repostedNotificationIsStillDiscarded() {
        assertTrue(isSameIncomeNotice(
            earlier, NotificationSource.BBVA.sourceApp, 2401L, earlier.occurredAtMillis + 10 * 60 * 1000L,
            earlier.notificationKey, earlier.rawNotificationText, window
        ))
    }

    @Test
    fun sameAmountArrivingAgainImmediatelyIsDiscarded() {
        assertTrue(isSameIncomeNotice(
            earlier, NotificationSource.BBVA.sourceApp, 2401L, earlier.occurredAtMillis + 30_000L,
            "otra-clave", "texto distinto", window
        ))
    }

    @Test
    fun otherBankIsNeverADuplicate() {
        assertFalse(isSameIncomeNotice(
            earlier, NotificationSource.REVOLUT.sourceApp, 2401L, earlier.occurredAtMillis,
            earlier.notificationKey, earlier.rawNotificationText, window
        ))
    }
}
