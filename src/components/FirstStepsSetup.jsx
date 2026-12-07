import { useCallback, useEffect, useState } from 'react'
import { Banknote, BrainCircuit, FileUp, Loader2 } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { isCashAccount } from '@/lib/account-types'
import { parseAmountCell } from '@/lib/csv-import'
import {
  isFinanzasAndroid,
  setNativeAiProcessingConsent,
} from '@/lib/native-captures'

// Asistente de primeros pasos: se muestra una vez por usuario y dispositivo,
// después de los permisos de bienvenida. Pregunta por el consentimiento de IA,
// el efectivo disponible y si se quiere importar un extracto del banco.

export const FIRST_STEPS_DONE_EVENT = 'finanzas:first-login-step-done'

function readKey(key) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function saveKey(key, value) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento, el asistente se cierra solo para esta sesión.
  }
}

const handled = (value) => ['completed', 'skipped'].includes(value)

function permissionsHandled(userId) {
  const key = isFinanzasAndroid()
    ? 'finanzas:first-login-permissions:v2:' + userId
    : 'finanzas:first-login-web-notifications:v1:' + userId
  return handled(readKey(key))
}

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    useGrouping: 'always',
  }).format(Number(value || 0))

const STEPS = ['ai', 'cash', 'import']

export default function FirstStepsSetup({ userId }) {
  const storageKey = 'finanzas:first-steps:v1:' + userId
  const [visible, setVisible] = useState(false)
  const [step, setStep] = useState('ai')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cashAccount, setCashAccount] = useState(null)
  const [cashLoaded, setCashLoaded] = useState(false)
  const [cashInput, setCashInput] = useState('')

  useEffect(() => {
    const check = () =>
      setVisible(!handled(readKey(storageKey)) && permissionsHandled(userId))
    check()
    window.addEventListener(FIRST_STEPS_DONE_EVENT, check)
    return () => window.removeEventListener(FIRST_STEPS_DONE_EVENT, check)
  }, [storageKey, userId])

  useEffect(() => {
    if (!visible || cashLoaded) return undefined
    let active = true
    apiFetch('/api/cuentas', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : []))
      .then((accounts) => {
        if (!active) return
        const cash = (Array.isArray(accounts) ? accounts : []).find(
          (account) => isCashAccount(account) && account.currencyCode === 'EUR',
        )
        setCashAccount(cash || null)
        if (cash && Number(cash.balance))
          setCashInput(String(cash.balance).replace('.', ','))
      })
      .catch(() => {})
      .finally(() => active && setCashLoaded(true))
    return () => {
      active = false
    }
  }, [visible, cashLoaded])

  const finish = useCallback(
    (result = 'completed') => {
      saveKey(storageKey, result)
      setVisible(false)
    },
    [storageKey],
  )

  const next = () => {
    setError('')
    const index = STEPS.indexOf(step)
    if (index < STEPS.length - 1) setStep(STEPS[index + 1])
    else finish()
  }

  const saveConsent = async (granted) => {
    setBusy(true)
    setError('')
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          ai_processing_consent: granted,
          ai_processing_consent_at: granted ? new Date().toISOString() : null,
        })
        .eq('id', userId)
      if (updateError) throw updateError
      await setNativeAiProcessingConsent(granted)
      next()
    } catch (saveError) {
      console.warn('Primeros pasos: consentimiento no guardado', saveError)
      setError(
        'No se pudo guardar tu elección. Comprueba la conexión e inténtalo de nuevo.',
      )
    } finally {
      setBusy(false)
    }
  }

  const saveCash = async (override) => {
    const amount =
      override !== undefined
        ? override
        : cashInput.trim()
          ? parseAmountCell(cashInput)
          : 0
    if (amount === null || amount < 0 || amount > 1_000_000) {
      setError('Escribe una cantidad válida, por ejemplo 120 o 85,50.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const unchanged =
        cashAccount &&
        cashAccount.isActive !== false &&
        Math.round(Number(cashAccount.balance) * 100) ===
          Math.round(amount * 100)
      if (!unchanged) {
        const body = cashAccount
          ? { accountId: cashAccount.id, isActive: true, balance: amount }
          : {
              name: 'Efectivo',
              institution: '',
              accountType: 'cash',
              currencyCode: 'EUR',
              openingBalance: amount,
            }
        const response = await apiFetch('/api/cuentas', {
          method: cashAccount ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok)
          throw new Error(
            result.error ||
              'No se pudo guardar tu efectivo. Inténtalo de nuevo.',
          )
        window.dispatchEvent(new Event('finanzas:attention-refresh'))
      }
      next()
    } catch (saveError) {
      setError(
        saveError instanceof TypeError
          ? 'No se pudo conectar. Comprueba la conexión e inténtalo de nuevo.'
          : saveError.message,
      )
    } finally {
      setBusy(false)
    }
  }

  const openImport = () => {
    finish()
    window.dispatchEvent(
      new CustomEvent('finanzas:open-page', { detail: 'Importar extracto' }),
    )
  }

  if (!visible) return null

  const index = STEPS.indexOf(step)
  const primary =
    'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50'
  const secondary =
    'mt-3 flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-700 px-4 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50'

  return (
    <div
      className="fixed inset-0 z-[99] overflow-y-auto bg-[#0b0e12]/[0.97] px-4 py-6 backdrop-blur-xl"
      role="presentation"
    >
      <div className="flex min-h-full items-center justify-center">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="first-steps-title"
          className="w-full max-w-lg rounded-3xl border border-slate-700/80 bg-slate-900 p-5 shadow-2xl shadow-black/40 sm:p-8"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-emerald-400">
              Primeros pasos · {index + 1} de {STEPS.length}
            </p>
            <div className="flex gap-1.5" aria-hidden="true">
              {STEPS.map((item, position) => (
                <span
                  key={item}
                  className={`h-1.5 w-6 rounded-full ${position <= index ? 'bg-emerald-400' : 'bg-slate-700'}`}
                />
              ))}
            </div>
          </div>

          {step === 'ai' && (
            <>
              <span className="mt-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-400/10 text-violet-300">
                <BrainCircuit className="h-6 w-6" />
              </span>
              <h1
                id="first-steps-title"
                className="mt-4 text-2xl font-bold tracking-tight text-white"
              >
                Consentimiento para procesamiento externo
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                <strong className="text-white">Desactivado:</strong> se usan las
                reglas y los clasificadores deterministas, sin llamar a
                proveedores de IA.
              </p>
              <p className="mt-3 rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5 text-xs leading-5 text-slate-400">
                Si das tu consentimiento, el texto de los avisos bancarios (con
                los números de cuenta y tarjeta ocultos) y los nombres de tus
                categorías pueden enviarse a un proveedor de IA para clasificar
                mejor tus movimientos. Nada se registra sin que lo confirmes, y
                puedes retirarlo cuando quieras en Ajustes.
              </p>
              {error && (
                <p role="alert" className="mt-4 text-sm text-rose-300">
                  {error}
                </p>
              )}
              <div className="mt-6">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveConsent(true)}
                  className={primary}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Dar consentimiento
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveConsent(false)}
                  className={secondary}
                >
                  Mantener desactivado
                </button>
              </div>
            </>
          )}

          {step === 'cash' && (
            <>
              <span className="mt-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                <Banknote className="h-6 w-6" />
              </span>
              <h1
                id="first-steps-title"
                className="mt-4 text-2xl font-bold tracking-tight text-white"
              >
                ¿Cuánto dinero tienes en efectivo?
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Finanzas activa tu cuenta «Efectivo». Escribe lo que llevas
                ahora en billetes y monedas; podrás cambiarlo cuando quieras en
                Cuentas.
              </p>
              <label
                htmlFor="first-steps-cash"
                className="mt-5 block text-sm font-medium text-slate-300"
              >
                Efectivo disponible
              </label>
              <div className="relative mt-1.5">
                <input
                  id="first-steps-cash"
                  inputMode="decimal"
                  autoComplete="off"
                  value={cashInput}
                  onChange={(event) => setCashInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void saveCash()
                  }}
                  placeholder="0,00"
                  className="min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 pl-4 pr-10 text-lg font-semibold tabular-nums text-white outline-none focus:border-emerald-400"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                  €
                </span>
              </div>
              {cashAccount && (
                <p className="mt-2 text-xs text-slate-400">
                  Saldo actual de «{cashAccount.name}»:{' '}
                  {euro(cashAccount.balance)}
                </p>
              )}
              {error && (
                <p role="alert" className="mt-3 text-sm text-rose-300">
                  {error}
                </p>
              )}
              <div className="mt-6">
                <button
                  type="button"
                  disabled={busy || !cashLoaded}
                  onClick={() => void saveCash()}
                  className={primary}
                >
                  {(busy || !cashLoaded) && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Guardar y continuar
                </button>
                <button
                  type="button"
                  disabled={busy || !cashLoaded}
                  onClick={() => (cashAccount ? next() : void saveCash(0))}
                  className={secondary}
                >
                  Lo haré más tarde
                </button>
              </div>
            </>
          )}

          {step === 'import' && (
            <>
              <span className="mt-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/20 bg-sky-400/10 text-sky-300">
                <FileUp className="h-6 w-6" />
              </span>
              <h1
                id="first-steps-title"
                className="mt-4 text-2xl font-bold tracking-tight text-white"
              >
                ¿Importamos tus movimientos del banco?
              </h1>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                Descarga el extracto de tu banco en <strong>PDF o CSV</strong> y
                súbelo. Revisarás cada movimiento antes de guardarlo, y el
                archivo se lee en tu dispositivo.
              </p>
              <div className="mt-6">
                <button type="button" onClick={openImport} className={primary}>
                  <FileUp className="h-4 w-4" />
                  Importar extracto
                </button>
                <button
                  type="button"
                  onClick={() => finish()}
                  className={secondary}
                >
                  Ahora no
                </button>
              </div>
              <p className="mt-4 text-center text-xs text-slate-500">
                Lo encontrarás siempre en Más → Importar extracto.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
