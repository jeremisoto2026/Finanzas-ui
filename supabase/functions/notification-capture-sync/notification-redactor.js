const IBAN = /\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]){11,30}\b/gi
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const CARD = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g
const PHONE = /(?<!\w)\+?\d[\d .()/-]{7,}\d(?!\w)/g
const LONG_DIGITS = /(?<!\d)\d{7,}(?!\d)/g
const BALANCE_LINE = /\b(saldo|balance|disponible|available|l[ií]mite|limit|saldo actual|available balance)\b/i
const PERSON_AFTER_TRANSFER = /(\b(?:bizum\s+(?:de|a)|te\s+ha[n]?\s+(?:enviado|transferido)|has\s+(?:enviado|transferido)|from|to)\s+)([A-ZÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})/giu
const PERSON_AFTER_RECEIVED = /(\b(?:recibido\s+de|received\s+from|enviado\s+a)\s+)([A-ZÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})/giu

const PERSON_BEFORE_INCOMING = /([A-ZÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})(\s+te\s+ha[n]?\s+(?:enviado|transferido))/giu
const PERSON_AFTER_BIZUM = /(\bbizum\s+a\s+)([A-ZÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}'’.-]+){0,2})/giu

export function redactNotificationText(value, { redactPeople = true } = {}) {
  const lines = String(value ?? "").slice(0, 4_000).split(/\r?\n/).filter((line) => !BALANCE_LINE.test(line))
  let result = lines.join("\n")
    .replace(IBAN, "[CUENTA]")
    .replace(EMAIL, "[EMAIL]")
    .replace(CARD, "[TARJETA]")
    .replace(PHONE, "[TELÉFONO]")
    .replace(LONG_DIGITS, "[DÍGITOS]")
  if (redactPeople) {
    result = result.replace(PERSON_AFTER_TRANSFER, "$1[PERSONA]")
      .replace(PERSON_AFTER_RECEIVED, "$1[PERSONA]")
      .replace(PERSON_BEFORE_INCOMING, "[PERSONA]$2")
      .replace(PERSON_AFTER_BIZUM, "$1[PERSONA]")
  }
  return result.replace(/[ \t]{2,}/g, " ").trim().slice(0, 4_000)
}
