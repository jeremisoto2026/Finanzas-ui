// Deterministic redaction applied before notification text is stored or sent to an AI provider.
// Mirrors android/app/src/main/java/com/finanzas/companion/NotificationRedactor.kt; both
// implementations must pass android/app/src/test/resources/notification-redaction-cases.json.

// IBAN in compact or 4-character groups. Case-sensitive so lowercase words ("de 500") are never absorbed.
const IBAN = /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}\b/g
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const CARD = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g
// No dots or slashes: amounts ("1.234,56") and dates ("06/12/2026") are not phone numbers.
const PHONE = /(?<!\w|\d[.,])\+?\d[\d ()-]{7,}\d(?!\w|[.,]\d)/g
const LONG_DIGITS = /(?<!\d)\d{7,}(?!\d)/g
const BALANCE_KEYWORD = /\b(?:saldo|balance|l[ií]mite|limit)\b/i
const CLAUSE_BREAK = /[.;|·:!?]\s/g

// Names are only masked on lines that describe a person-to-person transfer, so merchants in
// card payments ("Payment to Netflix") keep their name for categorisation.
const TRANSFER_CONTEXT = /\b(?:bizum|transferencia|transfer|te\s+ha[n]?\s+(?:enviado|transferido)|has\s+(?:enviado|recibido)|recibid[oa]s?|sent|received)\b/i
const NAME_WORD = "\\p{Lu}[\\p{L}'’-]*"
const NOT_PLACEHOLDER = "(?!(?:EUR|USD|GBP|IBAN|BIZUM|Bizum)\\b)"
const NAME = `(?<!\\p{L})${NOT_PLACEHOLDER}${NAME_WORD}(?:\\s+${NOT_PLACEHOLDER}${NAME_WORD}){0,2}`
const PERSON_AFTER_PREPOSITION = new RegExp(`(\\b(?:[Dd]e|[Aa]|[Pp]ara|[Ff]rom|[Tt]o)\\s+)${NAME}`, "gu")
const PERSON_BEFORE_INCOMING = new RegExp(`${NAME}(\\s+(?:te\\s+ha[n]?\\s+(?:enviado|transferido)|sent\\s+you))`, "gu")

function removeBalanceClause(line) {
  const match = BALANCE_KEYWORD.exec(line)
  if (!match) return line
  let clauseStart = 0
  for (const breakMatch of line.matchAll(CLAUSE_BREAK)) {
    if (breakMatch.index >= match.index) break
    clauseStart = breakMatch.index + 1
  }
  return line.slice(0, clauseStart).trim()
}

function redactPeopleInLine(line) {
  if (!TRANSFER_CONTEXT.test(line)) return line
  return line
    .replace(PERSON_AFTER_PREPOSITION, "$1[PERSONA]")
    .replace(PERSON_BEFORE_INCOMING, "[PERSONA]$1")
}

export function redactNotificationText(value, { redactPeople = true } = {}) {
  const lines = String(value ?? "").slice(0, 4_000).split(/\r?\n/)
    .map(removeBalanceClause)
    .filter((line) => line.trim().length > 0)
  let result = lines.join("\n")
    .replace(IBAN, "[CUENTA]")
    .replace(EMAIL, "[EMAIL]")
    .replace(CARD, "[TARJETA]")
    .replace(PHONE, "[TELÉFONO]")
    .replace(LONG_DIGITS, "[DÍGITOS]")
  if (redactPeople) result = result.split("\n").map(redactPeopleInLine).join("\n")
  return result.replace(/[ \t]{2,}/g, " ").trim().slice(0, 4_000)
}
