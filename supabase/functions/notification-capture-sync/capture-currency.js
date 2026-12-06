/**
 * Currency sent by the phone for a capture. Missing means EUR (older APKs);
 * anything that is not a three-letter ISO code is rejected. No conversion is
 * ever done here: a foreign-currency capture stays pending and the review
 * asks for the amount in the account's currency.
 */
export function parseCaptureCurrency(value) {
  const code = String(value ?? "").trim().toUpperCase() || "EUR"
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new Error("La moneda del movimiento no es válida.")
  }
  return code
}

/** Accounts linked explicitly by the user are kept even when the currency differs. */
export function accountCurrencyMatches(account, currencyCode) {
  return String(account?.currency_code || "EUR").trim().toUpperCase() === currencyCode
}
