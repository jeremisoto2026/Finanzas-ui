package com.finanzas.companion

import android.content.Context

object NotificationRedactor {
    private const val PREFS = "finanzas_notification_privacy"
    private const val KEY_REDACT_PEOPLE = "redact_clear_person_names"

    private val balanceLine = Regex(
        """(?im)^.*\\b(?:saldo|balance|disponible|l[ií]mite(?:\\s+disponible)?|available balance|credit limit)\\b.*(?:\\r?\\n|$)"""
    )
    private val iban = Regex(
        """(?i)\\b[A-Z]{2}\\d{2}(?:[\\s-]?[A-Z0-9]){11,30}\\b"""
    )
    private val email = Regex(
        """(?i)\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b"""
    )
    private val cardNumber = Regex(
        """(?<!\\d)(?:\\d[ -]?){13,19}(?!\\d)"""
    )
    private val longDigits = Regex(
        """(?<!\\d)\\+?\\d(?:[\\s().-]*\\d){6,}(?!\\d)"""
    )
    private val cardSuffix = Regex(
        """(?i)\\b((?:tarjeta|card)(?:\\s+(?:terminada|acabada|finalizada|ending)(?:\\s+en|\\s+in)?)\\s*)\\d{4}\\b"""
    )
    private val leadingPerson = Regex(
        """(^|\\n)([A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’.-]+(?:\\s+[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’.-]+){0,2})(?=\\s+(?:te ha enviado|te han enviado|te ha transferido|te han transferido|te ha mandado|te han mandado|te envió|te transfirió|te ha ingresado|te han ingresado))"""
    )
    private val bizumPerson = Regex(
        """(?i)((?:bizum|transferencia|transfer)\\s+(?:de|a|from|to)\\s+)([A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’.-]+(?:\\s+[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’.-]+){0,2})(?=\\s+(?:por|de|por importe|\\d|€|eur|usd|gbp)|$)"""
    )

    fun shouldRedactPeople(context: Context): Boolean =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_REDACT_PEOPLE, true)

    fun setRedactPeople(context: Context, enabled: Boolean) {
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_REDACT_PEOPLE, enabled)
            .apply()
    }

    fun redact(value: String, redactPeople: Boolean = true): String {
        var text = value.replace("\\u0000", "").replace("\\r", "")
        text = balanceLine.replace(text, "")
        text = iban.replace(text, "[DATO]")
        text = email.replace(text, "[DATO]")
        text = cardSuffix.replace(text, "$1[DATO]")
        text = cardNumber.replace(text, "[DATO]")
        text = longDigits.replace(text, "[DATO]")
        if (redactPeople) {
            text = leadingPerson.replace(text, "$1[PERSONA]")
            text = bizumPerson.replace(text, "$1[PERSONA]")
        }
        return text.split('\\n')
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .joinToString("\\n")
            .take(4_000)
    }
}
