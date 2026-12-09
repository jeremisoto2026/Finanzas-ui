/**
 * Reconoce un ingreso que es alguien devolviéndote dinero: «Ana me devolvió
 * la cena» con Ana en «Me deben». Sin dependencias para poder probarlo solo.
 */

function plain(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
}

function words(text) {
  return plain(text).match(/[a-z0-9ñ]+/g) || []
}

const OPEN_STATUSES = new Set(['open', 'partially_settled'])

function isOpenReceivable(debt) {
  if (!debt || debt.direction !== 'receivable') return false
  if (Number(debt.outstandingAmount || 0) <= 0) return false
  return !debt.status || OPEN_STATUSES.has(debt.status)
}

/**
 * La deuda «me deben» cuya persona aparece en el texto. Vale el nombre
 * completo o solo el nombre de pila si no hay dos personas que lo compartan.
 * Devuelve null si no hay ninguna o si el texto encaja con varias.
 */
export function findRepaymentDebt(text, debts) {
  const said = words(text)
  if (!said.length) return null
  const saidSet = new Set(said)
  const open = (debts || []).filter(isOpenReceivable)

  const full = open.filter((debt) => {
    const name = words(debt.personName)
    return name.length > 0 && name.every((word) => saidSet.has(word))
  })
  if (full.length) return pickOne(full)

  const byFirstName = open.filter((debt) => {
    const [first] = words(debt.personName)
    return first && first.length >= 3 && saidSet.has(first)
  })
  const people = new Set(byFirstName.map((debt) => plain(debt.personName)))
  if (people.size === 1) return pickOne(byFirstName)
  return null
}

// Una misma persona puede tener varias deudas: la más antigua primero.
function pickOne(list) {
  const people = new Set(list.map((debt) => plain(debt.personName)))
  if (people.size > 1) return null
  return list
    .slice()
    .sort((a, b) =>
      String(a.dueOn || '9999').localeCompare(String(b.dueOn || '9999')),
    )[0]
}

/** Comprueba en céntimos que lo devuelto no supera lo pendiente. */
export function repaymentProblem(amount, debt) {
  const cents = Math.round(Number(amount) * 100)
  const pending = Math.round(Number(debt?.outstandingAmount || 0) * 100)
  if (!Number.isFinite(cents) || cents <= 0)
    return 'El importe debe ser positivo.'
  if (cents > pending) return 'exceeds'
  return ''
}

/** Lo que quedará pendiente después de la devolución, en euros. */
export function remainingAfter(amount, debt) {
  const cents =
    Math.round(Number(debt?.outstandingAmount || 0) * 100) -
    Math.round(Number(amount) * 100)
  return Math.max(0, cents) / 100
}
