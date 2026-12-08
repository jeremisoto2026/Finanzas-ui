package com.finanzas.companion

/**
 * Redacts direct identifiers and balance clauses before retaining or sending notification text.
 * Mirrors supabase/functions/notification-capture-sync/notification-redactor.js; both
 * implementations must pass src/test/resources/notification-redaction-cases.json.
 */
object NotificationRedactor {
    // Case-sensitive so lowercase words ("de 500") are never absorbed into an IBAN.
    private val iban = Regex("""\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}\b""")
    private val email = Regex("""(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b""")
    private val card = Regex("""(?<!\d)(?:\d[ -]?){13,19}(?!\d)""")
    // No dots or slashes: amounts ("1.234,56") and dates ("06/12/2026") are not phone numbers.
    private val phone = Regex("""(?<!\w|\d[.,])\+?\d[\d ()-]{7,}\d(?!\w|[.,]\d)""")
    private val longDigits = Regex("""(?<!\d)\d{7,}(?!\d)""")
    private val balanceKeyword = Regex("""(?i)\b(?:saldo|balance|l[ií]mite|limit)\b""")
    private val clauseBreak = Regex("""[.;|·:!?]\s""")

    // Names are only masked on lines that describe a person-to-person transfer.
    private val transferContext = Regex(
        """(?i)\b(?:bizum|transferencia|transfer|te\s+ha[n]?\s+(?:enviado|transferido)|has\s+(?:enviado|recibido)|recibid[oa]s?|sent|received)\b""",
    )
    private const val NAME_WORD = """\p{Lu}[\p{L}'’-]*"""
    private const val NOT_PLACEHOLDER = """(?!(?:EUR|USD|GBP|IBAN|BIZUM|Bizum)\b)"""
    private const val NAME = """(?<!\p{L})$NOT_PLACEHOLDER$NAME_WORD(?:\s+$NOT_PLACEHOLDER$NAME_WORD){0,2}"""
    private val personAfterPreposition = Regex("""(\b(?:[Dd]e|[Aa]|[Pp]ara|[Ff]rom|[Tt]o)\s+)$NAME""")
    private val personBeforeIncoming = Regex("""$NAME(\s+(?:te\s+ha[n]?\s+(?:enviado|transferido)|sent\s+you))""")

    private fun removeBalanceClause(line: String): String {
        val match = balanceKeyword.find(line) ?: return line
        var clauseStart = 0
        for (breakMatch in clauseBreak.findAll(line)) {
            if (breakMatch.range.first >= match.range.first) break
            clauseStart = breakMatch.range.first + 1
        }
        return line.substring(0, clauseStart).trim()
    }

    private fun redactPeopleInLine(line: String): String {
        if (!transferContext.containsMatchIn(line)) return line
        val afterPreposition = personAfterPreposition.replace(line) { it.groupValues[1] + "[PERSONA]" }
        return personBeforeIncoming.replace(afterPreposition) { "[PERSONA]" + it.groupValues[1] }
    }

    fun redact(value: String?, redactPeople: Boolean = true): String {
        if (value.isNullOrBlank()) return ""
        var result = value.take(4_000).lines()
            .map(::removeBalanceClause)
            .filter { it.isNotBlank() }
            .joinToString("\n")
        result = iban.replace(result, "[CUENTA]")
        result = email.replace(result, "[EMAIL]")
        result = card.replace(result, "[TARJETA]")
        result = phone.replace(result, "[TELÉFONO]")
        result = longDigits.replace(result, "[DÍGITOS]")
        if (redactPeople) result = result.lines().joinToString("\n", transform = ::redactPeopleInLine)
        return result.replace(Regex("""[ \t]{2,}"""), " ").trim().take(4_000)
    }
}
