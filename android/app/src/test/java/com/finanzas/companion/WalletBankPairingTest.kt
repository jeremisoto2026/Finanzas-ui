package com.finanzas.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WalletBankPairingTest {
    private val caixaApp = NotificationSource(
        "android:es.lacaixa.mobile.android.newwapicon",
        "es.lacaixa.mobile.android.newwapicon",
        "CaixaBank",
        true
    )

    private fun walletCapture(merchant: String, issuer: String?) = LocalCapture(
        id = "00000000-0000-4000-8000-000000000001",
        merchant = merchant,
        merchantKey = NotificationParser.normalizeMerchantKey(merchant),
        amountCents = 340L,
        currencyCode = "EUR",
        occurredAtMillis = 1_794_958_920_000L,
        accountName = issuer,
        categorySuggestion = null,
        sources = setOf(NotificationSource.GOOGLE_WALLET),
        notificationKeys = emptySet(),
        isPaired = false
    )

    private fun bankPayment(source: NotificationSource, merchant: String) = ParsedPayment(
        source = source,
        merchant = merchant,
        merchantKey = NotificationParser.normalizeMerchantKey(merchant),
        amountCents = 340L,
        occurredAtMillis = 1_794_958_950_000L,
        accountName = source.label
    )

    @Test
    fun issuerNamedByWalletMatchesTheBankApp() {
        assertEquals(true, walletIssuerMatchesBank("Caixabank", "CaixaBank"))
        assertEquals(true, walletIssuerMatchesBank("BBVA", "BBVA"))
        assertEquals(true, walletIssuerMatchesBank("Revolut", "Revolut"))
        assertEquals(false, walletIssuerMatchesBank("Caixabank", "BBVA"))
        assertNull(walletIssuerMatchesBank(null, "BBVA"))
    }

    @Test
    fun pairsWhenTheBankWritesTheMerchantDifferently() {
        val wallet = walletCapture("BAR DE EL PARQUE", "Caixabank")
        val bank = bankPayment(caixaApp, "Compra BAR PARQUE SL")
        assertTrue(canPairWalletAndBank(wallet, bank))
    }

    @Test
    fun neverPairsWithAnotherBank() {
        val wallet = walletCapture("BAR DE EL PARQUE", "Caixabank")
        val bank = bankPayment(NotificationSource.BBVA, "BAR DE EL PARQUE")
        assertFalse(canPairWalletAndBank(wallet, bank))
    }

    @Test
    fun withoutIssuerTheMerchantMustMatch() {
        val wallet = walletCapture("Mercadona", null)
        assertTrue(canPairWalletAndBank(wallet, bankPayment(NotificationSource.BBVA, "MERCADONA")))
        assertFalse(canPairWalletAndBank(wallet, bankPayment(NotificationSource.BBVA, "Lidl")))
    }
}
