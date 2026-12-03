const BALANCE_LINE = /^.*\\b(?:saldo|balance|disponible|l[ií]mite(?:\\s+disponible)?|available balance|credit limit)\\b.*(?:\\r?\\n|$)/gimu
const IBAN = /\\b[A-Z]{2}\\d{2}(?:[\\s-]?[A-Z0-9]){11,30}\\b/giu
const EMAIL = /\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b/giu
const CARD_NUMBER = /(?<!\\d)(?:\\d[ -]?){13,19}(?!\\d)/gu
const LONG_DIGITS = /(?<!\\d)\\+?\\d(?:[\\s().-]*\\d){6,}(?!\\d)/gu
const CARD_SUFFIX = /\\b((?:tarjeta|card)(?:\\s+(?:terminada|acabada|finalizada|ending)(?:\\s+en|\\s+in)?)\\s*)\\d{4}\\b/giu
const NAME_TOKEN = '[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ\\'’.-]+'
const LEADING_PERSON = new RegExp('(^|\\n)(' + NAME_TOKEN + '(?:\\\\s+' + NAME_TOKEN + '){0,2})(?=\\\\s+(?:te ha enviado|te han enviado|te ha transferido|te han transferido|te ha mandado|te han mandado|te envió|te transfirió|te ha ingresado|te han ingresado))', 'gu')
const BIZUM_PERSON = new RegExp('((?:bizum|transferencia|transfer)\\\\s+(?:de|a|from|to)\\\\s+)(' + NAME_TOKEN + '(?:\\\\s+' + NAME_TOKEN + '){0,2})(?=\\\\s+(?:por|de|por importe|\\\\d|€|eur|usd|gbp)|$)', 'giu')

export function redactNotificationText(value, { redactPeople = true } = {}) {
  let text = String(value || '').replace(/\\u0000/g, '').replace(/\\r/g, '')
  text = text.replace(BALANCE_LINE, '')
  text = text.replace(IBAN, '[DATO]')
  text = text.replace(EMAIL, '[DATO]')
  text = text.replace(CARD_SUFFIX, '$1[DATO]')
  text = text.replace(CARD_NUMBER, '[DATO]')
  text = text.replace(LONG_DIGITS, '[DATO]')
  if (redactPeople) {
    text = text.replace(LEADING_PERSON, '$1[PERSONA]')
    text = text.replace(BIZUM_PERSON, '$1[PERSONA]')
  }
  return text.split('\\n').map((line) => line.trim()).filter(Boolean).join('\\n').slice(0, 4_000)
}
