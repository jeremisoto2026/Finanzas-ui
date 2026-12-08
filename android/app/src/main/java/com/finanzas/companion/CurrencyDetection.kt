package com.finanzas.companion

/**
 * Task 7.9 (level 1): recognise the currency written next to an amount so that a payment in
 * another currency is no longer discarded. Accounts stay in euros: nothing is converted, and the
 * review screen asks for the amount in the account currency when they differ.
 * Only two-decimal currencies are listed so amounts keep the existing cents arithmetic.
 */
object CurrencyDetection {
    /** Regex alternation of supported symbols and ISO codes, longest first. */
    const val TOKEN = """US\$|€|EUR|USD|\$|£|GBP|CHF|CAD|AUD|MXN|SEK|NOK|DKK|PLN"""

    fun codeFor(token: String?): String = when (val value = token?.trim()?.uppercase().orEmpty()) {
        "", "€", "EUR" -> "EUR"
        "$", "US$", "USD" -> "USD"
        "£", "GBP" -> "GBP"
        else -> value
    }
}
