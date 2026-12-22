import { useEffect, useRef } from 'react'
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  PiggyBank,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { normalizeAccountType } from '@/lib/account-types'
import { formatAmount } from '@/lib/capture-format'
import {
  methodsForAccount,
  pickMethodForAccount,
  rememberAccountMethod,
  rememberedAccountId,
  rememberedMethod,
} from '@/lib/payment-methods'

const ACCOUNT_ICONS = {
  bank: { Icon: Landmark, tone: 'bg-sky-400/10 text-sky-300' },
  cash: { Icon: Banknote, tone: 'bg-emerald-400/10 text-emerald-300' },
  debit_card: { Icon: CreditCard, tone: 'bg-violet-400/10 text-violet-300' },
  credit_card: { Icon: CreditCard, tone: 'bg-violet-400/10 text-violet-300' },
  digital_wallet: { Icon: Smartphone, tone: 'bg-amber-400/10 text-amber-300' },
  savings: { Icon: PiggyBank, tone: 'bg-pink-400/10 text-pink-300' },
  other: { Icon: Wallet, tone: 'bg-slate-400/10 text-slate-300' },
}

// Colores por tipo de movimiento: rojo para gastos, verde para ingresos.
const ACCENTS = {
  expense: {
    chip: 'border-rose-400/70 bg-rose-400/10 ring-1 ring-rose-400/40',
    check: 'bg-rose-500 text-white',
    segment: 'bg-rose-500/20 text-rose-100 ring-1 ring-rose-400/40',
    auto: 'bg-rose-400/10 text-rose-200',
    focus: 'focus-visible:ring-rose-400/60',
  },
  income: {
    chip: 'border-emerald-400/70 bg-emerald-400/10 ring-1 ring-emerald-400/40',
    check: 'bg-emerald-500 text-slate-950',
    segment: 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40',
    auto: 'bg-emerald-400/10 text-emerald-200',
    focus: 'focus-visible:ring-emerald-400/60',
  },
}

const iconFor = (account) =>
  ACCOUNT_ICONS[
    normalizeAccountType(account?.accountType ?? account?.account_type)
  ] || ACCOUNT_ICONS.other

/**
 * Elige la cuenta con botones y deduce el método de pago según el tipo de
 * cuenta: con efectivo o tarjeta lo pone solo; con un banco pregunta, pero
 * solo con las opciones que tienen sentido.
 */
export default function AccountMethodPicker({
  kind = 'expense',
  accounts = [],
  accountId,
  method,
  onChange,
  editing = false,
  loading = false,
  accountLabel,
  methodLabel,
  hint,
  children,
}) {
  const accent = ACCENTS[kind] || ACCENTS.expense
  const visibles = accounts.filter(
    (account) => account.isActive !== false || account.id === accountId,
  )
  const selected = accounts.find(
    (account) => String(account.id) === String(accountId),
  )
  const options = selected ? methodsForAccount(selected, kind) : []
  // Al editar un movimiento antiguo se conserva su método aunque no encaje.
  const methodOptions =
    editing && method && selected && !options.includes(method)
      ? [...options, method]
      : options

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  // En un alta nueva propone la última cuenta usada (o la única que haya).
  const preselected = useRef(false)
  useEffect(() => {
    if (editing || accountId || preselected.current || loading) return
    const activas = accounts.filter((account) => account.isActive !== false)
    if (!activas.length) return
    preselected.current = true
    const ultima = rememberedAccountId(kind)
    const propuesta =
      activas.find((account) => String(account.id) === ultima) ||
      (activas.length === 1 ? activas[0] : null)
    if (!propuesta) return
    onChangeRef.current({
      cuentaId: propuesta.id,
      metodo: pickMethodForAccount(
        propuesta,
        kind,
        rememberedMethod(kind, propuesta.id),
      ),
    })
  }, [accounts, accountId, editing, kind, loading])

  // Si la cuenta cambia por otra vía (p. ej. texto rápido), el método se ajusta.
  useEffect(() => {
    if (editing || !selected) return
    const posibles = methodsForAccount(selected, kind)
    if (!posibles.includes(method)) {
      onChangeRef.current({
        cuentaId: selected.id,
        metodo: pickMethodForAccount(
          selected,
          kind,
          rememberedMethod(kind, selected.id),
        ),
      })
    }
  }, [editing, kind, method, selected])

  const elegirCuenta = (account) => {
    const metodo = pickMethodForAccount(
      account,
      kind,
      rememberedMethod(kind, account.id),
    )
    rememberAccountMethod(kind, account.id, metodo)
    onChange({ cuentaId: account.id, metodo })
  }

  const elegirMetodo = (metodo) => {
    rememberAccountMethod(kind, accountId, metodo)
    onChange({ cuentaId: accountId, metodo })
  }

  const moverConFlechas = (event, items, currentIndex, select) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']
    if (!keys.includes(event.key) || !items.length) return
    event.preventDefault()
    const paso =
      event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1
    let index = Math.max(0, currentIndex)
    for (let i = 0; i < items.length; i += 1) {
      index = (index + paso + items.length) % items.length
      if (!items[index].disabled) break
    }
    select(items[index])
    const group = event.currentTarget
    requestAnimationFrame(() => {
      group.querySelector('[aria-checked="true"]')?.focus()
    })
  }

  const accountItems = visibles.map((account) => ({
    account,
    disabled: account.isActive === false,
  }))
  const currentAccountIndex = accountItems.findIndex(
    (item) => item.account.id === selected?.id,
  )

  return (
    <div className="space-y-4">
      <div>
        <p
          id={`${kind}-account-label`}
          className="text-sm font-medium text-slate-300"
        >
          {accountLabel}
        </p>
        {loading ? (
          <p className="mt-2 text-sm text-slate-400">Cargando cuentas…</p>
        ) : visibles.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-slate-700 px-3.5 py-3 text-sm text-slate-400">
            No hay cuentas disponibles. Crea una en «Cuentas».
          </p>
        ) : (
          <div
            role="radiogroup"
            aria-labelledby={`${kind}-account-label`}
            aria-required="true"
            className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3"
            onKeyDown={(event) =>
              moverConFlechas(
                event,
                accountItems,
                currentAccountIndex,
                (item) => elegirCuenta(item.account),
              )
            }
          >
            {accountItems.map(({ account, disabled }) => {
              const checked = account.id === selected?.id
              const { Icon, tone } = iconFor(account)
              return (
                <button
                  key={account.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  disabled={disabled}
                  tabIndex={
                    checked || (!selected && account === visibles[0]) ? 0 : -1
                  }
                  onClick={() => elegirCuenta(account)}
                  className={
                    'relative flex min-h-[58px] min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ' +
                    accent.focus +
                    ' ' +
                    (checked
                      ? accent.chip
                      : 'border-slate-700 bg-slate-950 hover:border-slate-600')
                  }
                >
                  <span
                    className={
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ' +
                      tone
                    }
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-100">
                      {account.name}
                    </span>
                    <span className="block truncate text-[11px] tabular-nums text-slate-400">
                      {disabled
                        ? 'Desactivada'
                        : formatAmount(account.balance, account.currencyCode)}
                    </span>
                  </span>
                  {checked && (
                    <span
                      className={
                        'absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full ' +
                        accent.check
                      }
                      aria-hidden="true"
                    >
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
        {hint && (
          <p className="mt-1.5 text-xs font-normal text-slate-400">{hint}</p>
        )}
        {children}
      </div>

      {selected && methodOptions.length === 1 && (
        <p
          className={
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ' +
            accent.auto
          }
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          Método: {methodOptions[0]} (automático)
        </p>
      )}

      {selected && methodOptions.length > 1 && (
        <div>
          <p
            id={`${kind}-method-label`}
            className="text-sm font-medium text-slate-300"
          >
            {methodLabel}
          </p>
          <div
            role="radiogroup"
            aria-labelledby={`${kind}-method-label`}
            className="mt-2 flex rounded-xl border border-slate-700 bg-slate-950 p-1"
            onKeyDown={(event) =>
              moverConFlechas(
                event,
                methodOptions.map((value) => ({ value })),
                methodOptions.indexOf(method),
                (item) => elegirMetodo(item.value),
              )
            }
          >
            {methodOptions.map((value) => {
              const checked = value === method
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  tabIndex={checked ? 0 : -1}
                  onClick={() => elegirMetodo(value)}
                  className={
                    'min-h-10 min-w-0 flex-1 truncate rounded-lg px-2 text-sm transition focus:outline-none focus-visible:ring-2 ' +
                    accent.focus +
                    ' ' +
                    (checked
                      ? 'font-semibold ' + accent.segment
                      : 'text-slate-400 hover:text-slate-200')
                  }
                >
                  {value}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
