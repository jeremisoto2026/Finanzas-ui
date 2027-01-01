package com.finanzas.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class IncomeNotificationClassifierTest {
    @Test
    fun classifiesExplicitPayrollCreditAsAutomaticCandidate() {
        val result = IncomeNotificationClassifier.classify(
            "Nómina abonada",
            "Hemos recibido tu nómina de 1.234,56 EUR"
        )
        assertEquals(IncomeNoticeDecision.AUTO_INCOME, result.decision)
        assertEquals(123456L, result.amountCents)
    }

    @Test
    fun keepsGenericIncomingTransferForManualReview() {
        val result = IncomeNotificationClassifier.classify(
            "Transferencia recibida",
            "Has recibido una transferencia de 75,00 EUR"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(7500L, result.amountCents)
    }

    @Test
    fun incomingTransferBetweenOwnAccountsRemainsForManualReview() {
        val result = IncomeNotificationClassifier.classify(
            "Transferencia recibida",
            "Transferencia de 10,00 EUR entre mis cuentas BBVA y Revolut"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(1000L, result.amountCents)
    }

    @Test
    fun incomingTransferWithoutArticleStillRequiresManualReview() {
        val result = IncomeNotificationClassifier.classify(
            "BBVA",
            "Has recibido transferencia de 25,00 EUR"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(2500L, result.amountCents)
    }

    @Test
    fun ownAccountTransfersAreNotBlockedFromExpenseParser() {
        assertEquals(
            false,
            IncomeNotificationClassifier.shouldSkipExpense(
                "Transferencia recibida",
                "Traspaso de 10,00 EUR entre mis cuentas"
            )
        )
    }

    @Test
    fun ignoresBalanceAndAvailableFundsNotifications() {
        val result = IncomeNotificationClassifier.classify(
            "Saldo actualizado",
            "Tu saldo disponible es 1.234,56 EUR"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
    }

    @Test
    fun doesNotTreatFailedCreditAsIncome() {
        val result = IncomeNotificationClassifier.classify(
            "Ingreso rechazado",
            "El abono recibido de 50,00 EUR ha sido cancelado"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
    }

    @Test
    fun requiresOneUnambiguousAmount() {
        val result = IncomeNotificationClassifier.classify(
            "Nómina abonada",
            "Hemos recibido tu nómina. Saldo: 1.500,00 EUR. Abono: 1.200,00 EUR"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertNull(result.amountCents)
    }

    @Test
    fun keepsIncomingTransferWithoutAmountForReviewRatherThanInventingOne() {
        val result = IncomeNotificationClassifier.classify(
            "Transferencia recibida",
            "Has recibido una transferencia"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertNull(result.amountCents)
    }

    @Test
    fun revolutSenderNotificationIsCapturedForManualReview() {
        val result = IncomeNotificationClassifier.classify(
            "José S.G.",
            "Te ha enviado 1€"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(100L, result.amountCents)
    }

    @Test
    fun ignoresNotificationsWithoutAnExplicitInboundSignal() {
        val result = IncomeNotificationClassifier.classify(
            "BBVA",
            "Se ha actualizado la información de tu cuenta"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
    }

    @Test
    fun unfamiliarPositiveBankMovementWithoutInboundWordingIsIgnored() {
        val result = IncomeNotificationClassifier.classify(
            "BBVA", "Movimiento a tu favor: 42,50 EUR", isFinancialSource = true
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(4250L, result.amountCents)
    }

    @Test
    fun capturesBizumAndRefundLikeCreditsForReview() {
        val bizum = IncomeNotificationClassifier.classify("Bizum", "Has recibido un Bizum de 18,00 EUR")
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, bizum.decision)
        assertEquals(1800L, bizum.amountCents)

        val refund = IncomeNotificationClassifier.classify("Revolut", "Devolución completada: 12,99 EUR")
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, refund.decision)
        assertEquals(1299L, refund.amountCents)
    }

    @Test
    fun ignoresOutgoingCardPurchaseAndFailedCredit() {
        val purchase = IncomeNotificationClassifier.classify("BBVA", "Compra realizada: 25,00 EUR")
        assertEquals(IncomeNoticeDecision.IGNORE, purchase.decision)

        val failed = IncomeNotificationClassifier.classify("BBVA", "Abono rechazado: 25,00 EUR")
        assertEquals(IncomeNoticeDecision.IGNORE, failed.decision)
    }

    @Test
    fun unknownNonFinancialAppDoesNotBecomeIncomeFromAmountAlone() {
        val result = IncomeNotificationClassifier.classify(
            "Juego", "Has conseguido 10 EUR de puntos", isFinancialSource = false
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
    }
    @Test
    fun bbvaAcceptedBizumPaymentIsOutgoingNeverIncome() {
        val result = IncomeNotificationClassifier.classify(
            "Pago aceptado ✅",
            "Aceptado el pago de 8,67 EUR en PAGO DE IMPUESTOS AEAT con Bizum"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
        assertNull(result.amountCents)
    }

    @Test
    fun outgoingBizumAndSentTransferAreNeverIncome() {
        val bizum = IncomeNotificationClassifier.classify(
            "Bizum", "Has enviado un Bizum de 18,00 EUR"
        )
        val transfer = IncomeNotificationClassifier.classify(
            "Transferencia", "Transferencia enviada de 75,00 EUR"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, bizum.decision)
        assertEquals(IncomeNoticeDecision.IGNORE, transfer.decision)
    }

    @Test
    fun receivedBizumRemainsManualIncomeReview() {
        val result = IncomeNotificationClassifier.classify(
            "Bizum recibido", "Has recibido un Bizum de 18,00 EUR"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(1800L, result.amountCents)
    }

    @Test
    fun genericBizumWithoutDirectionIsNotIncome() {
        val result = IncomeNotificationClassifier.classify(
            "Bizum", "Operación Bizum de 18,00 EUR"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
        assertNull(result.amountCents)
    }

    @Test
    fun suggestsPayrollCategoryForExplicitPayrollCredit() {
        val result = IncomeNotificationClassifier.classify(
            "Nómina abonada",
            "Hemos recibido tu nómina de 1.234,56 EUR"
        )
        assertEquals("Nómina", result.suggestedCategory)
        assertEquals(true, result.classificationConfidence >= 0.9)
    }

    @Test
    fun doesNotSuggestIncomeCategoryForAmbiguousTransfer() {
        val result = IncomeNotificationClassifier.classify(
            "Transferencia recibida",
            "Has recibido una transferencia de 75,00 EUR"
        )
        assertNull(result.suggestedCategory)
        assertEquals(0.0, result.classificationConfidence, 0.0)
    }

    @Test
    fun suggestsRefundCategoryWithoutAutoPostingIt() {
        val result = IncomeNotificationClassifier.classify(
            "Devolución completada",
            "Devolución abonada: 12,99 EUR"
        )
        assertEquals(IncomeNoticeDecision.AUTO_INCOME, result.decision)
        assertEquals("Devoluciones", result.suggestedCategory)
        assertEquals(true, result.classificationConfidence >= 0.9)
    }


    @Test
    fun recognizesExplicitRefundCreditWithEuroSymbolAndKeepsItForReview() {
        val result = IncomeNotificationClassifier.classify(
            "Devolución abonada",
            "DEVOLUCIÓN ABONADA 15 €"
        )
        assertEquals(IncomeNoticeDecision.AUTO_INCOME, result.decision)
        assertEquals(1500L, result.amountCents)
        assertEquals("Devoluciones", result.suggestedCategory)
        assertEquals(true, result.classificationConfidence >= 0.9)
    }

    @Test
    fun recognizesPluralInterestCreditAndKeepsItForManualReview() {
        val result = IncomeNotificationClassifier.classify(
            "Intereses abonados",
            "INTERESES ABONADOS 2 €"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(200L, result.amountCents)
        assertEquals("Ingresos financieros", result.suggestedCategory)
        assertEquals(true, result.classificationConfidence >= 0.9)
    }

    @Test
    fun genericCardPaymentIsNeverClassifiedAsIncome() {
        val result = IncomeNotificationClassifier.classify(
            "Pago con tarjeta",
            "PAGO CON TARJETA 20 €"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
        assertNull(result.amountCents)
    }

@Test
    fun incomingTransferFromOwnBankAccountRemainsForManualReview() {
        val result = IncomeNotificationClassifier.classify(
            "Revolut",
            "Has recibido 150,00 EUR mediante transferencia desde tu cuenta BBVA"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(15000L, result.amountCents)
    }

    @Test
    fun outgoingTransferToOwnBankAccountIsNotTreatedAsIncomeOrBlockedExpense() {
        val title = "BBVA"
        val body = "Has enviado una transferencia de 200,00 EUR a tu cuenta Revolut"
        val result = IncomeNotificationClassifier.classify(title, body)
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
        assertNull(result.amountCents)
        assertEquals(false, IncomeNotificationClassifier.shouldSkipExpense(title, body))
    }

    @Test
    fun atmWithdrawalIsNotCapturedAsAnExpenseOrIncome() {
        val title = "Revolut"
        val body = "Has retirado 60,00 EUR en efectivo en un cajero automático"
        val result = IncomeNotificationClassifier.classify(title, body)
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
        assertEquals(true, IncomeNotificationClassifier.shouldSkipExpense(title, body))
    }

    @Test
    fun cashDepositIntoOwnAccountIsNotANewIncome() {
        val result = IncomeNotificationClassifier.classify(
            "BBVA",
            "Has ingresado 120,00 EUR en efectivo en tu cuenta bancaria"
        )
        assertEquals(IncomeNoticeDecision.IGNORE, result.decision)
        assertNull(result.amountCents)
    }

    @Test
    fun loanRepaymentIsIncomeCandidateWithLoanRefundSuggestion() {
        val result = IncomeNotificationClassifier.classify(
            "Revolut",
            "Juan te ha devuelto 85,00 EUR de un préstamo anterior"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(8500L, result.amountCents)
        assertEquals("Devolución de préstamo", result.suggestedCategory)
    }

    @Test
    fun refundedCancelledPurchaseTakesPriorityOverCancellationSignal() {
        val result = IncomeNotificationClassifier.classify(
            "BBVA",
            "Compra con tarjeta de 29,90 EUR anulada. El importe ha sido devuelto a tu cuenta."
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(2990L, result.amountCents)
        assertEquals("Devoluciones", result.suggestedCategory)
    }
    @Test
    fun recognizesIncomingRevolutTransferInSpanishAndEnglish() {
        val spanish = IncomeNotificationClassifier.classify(
            "Revolut",
            "María te ha enviado 4,90 €"
        )
        val english = IncomeNotificationClassifier.classify(
            "Revolut",
            "Maria sent you €4.90"
        )
        val received = IncomeNotificationClassifier.classify(
            "Revolut",
            "Transfer received: €4.90"
        )

        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, spanish.decision)
        assertEquals(490L, spanish.amountCents)
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, english.decision)
        assertEquals(490L, english.amountCents)
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, received.decision)
        assertEquals(490L, received.amountCents)
    }

    @Test
    fun joseSenderNoticeForThreeHundredTenEuroIsIncomingReview() {
        val result = IncomeNotificationClassifier.classify(
            "Jose S.G.",
            "Te ha enviado 310 €"
        )
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(31000L, result.amountCents)
    }

    @Test
    fun keepsTheCurrencyOfAnIncomingForeignTransfer() {
        val usd = IncomeNotificationClassifier.classify("Transferencia recibida", "Has recibido 12,50 USD de Acme Inc")
        assertEquals(1250L, usd.amountCents)
        assertEquals("USD", usd.currencyCode)

        val gbp = IncomeNotificationClassifier.classify("Payment received", "You have received £8 from Acme")
        assertEquals(800L, gbp.amountCents)
        assertEquals("GBP", gbp.currencyCode)

        val eur = IncomeNotificationClassifier.classify("Transferencia recibida", "Has recibido una transferencia de 75,00 EUR")
        assertEquals("EUR", eur.currencyCode)
    }

    @Test
    fun walletRefundIsReviewedAsIncomeRefund() {
        val title = "ANTHROPIC IRELAND"
        val text = "Se ha reembolsado en la tarjeta Caixabank Visa Debit ••9081 el siguiente importe: -1,00 €"
        assertEquals(true, IncomeNotificationClassifier.isRefund(title, text))
        val result = IncomeNotificationClassifier.classify(title, text)
        assertEquals(IncomeNoticeDecision.NEEDS_REVIEW, result.decision)
        assertEquals(100L, result.amountCents)
        assertEquals("Devoluciones", result.suggestedCategory)
    }

    @Test
    fun walletPaymentIsNotARefund() {
        assertEquals(false, IncomeNotificationClassifier.isRefund("ANTHROPIC IRELAND", "1,00 € con Caixabank Visa Debit ••9081"))
    }
}
