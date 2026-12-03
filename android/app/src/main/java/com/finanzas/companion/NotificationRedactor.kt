package com.finanzas.companion

/** Redacts direct identifiers and balance-only lines before retaining notification text. */
object NotificationRedactor {
    private val iban = Regex("""(?i)\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]){11,30}\b""")
    private val email = Regex("""(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b""")
    private val card = Regex("""(?<!\d)(?:\d[ -]?){13,19}(?!\d)""")
    private val phone = Regex("""(?<!\w)\+?\d[\d .()/-]{7,}\d(?!\w)""")
    private val longDigits = Regex("""(?<!\d)\d{7,}(?!\d)""")
    private val balanceLine = Regex("""(?i)\b(saldo|balance|disponible|available|l[ií]mite|limit|saldo actual|available balance)\b""")
    private val personAfterTransfer = Regex("""(?i)(\b(?:bizum\s+(?:de|a)|te\s+ha[n]?\s+(?:enviado|transferido)|has\s+(?:enviado|transferido)|from|to)\s+)([\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})""")
    private val personAfterReceived = Regex("""(?i)(\b(?:recibido\s+de|received\s+from|enviado\s+a)\s+)([\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})""")

    private val personBeforeIncoming = Regex("""(?i)([\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})(\s+te\s+ha[n]?\s+(?:enviado|transferido))""")
    private val personAfterBizum = Regex("""(?i)(\bbizum\s+a\s+)([\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[\p{Lu}ÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})""")

    fun redact(value: String?, redactPeople: Boolean = true): String {
        if (value.isNullOrBlank()) return ""
        val lines = value.take(4_000).lines().filterNot { balanceLine.containsMatchIn(it) }
        var result = lines.joinToString("\n")
        result = iban.replace(result, "[CUENTA]")
        result = email.replace(result, "[EMAIL]")
        result = card.replace(result, "[TARJETA]")
        result = phone.replace(result, "[TELÉFONO]")
        result = longDigits.replace(result, "[DÍGITOS]")
        if (redactPeople) {
            result = personAfterTransfer.replace(result) { it.groupValues[1] + "[PERSONA]" }
            result = personAfterReceived.replace(result) { it.groupValues[1] + "[PERSONA]" }
            result = personBeforeIncoming.replace(result) { "[PERSONA]" + it.groupValues[2] }
            result = personAfterBizum.replace(result) { it.groupValues[1] + "[PERSONA]" }
        }
        return result.replace(Regex("""[ \t]{2,}"""), " ").trim().take(4_000)
    }
}
