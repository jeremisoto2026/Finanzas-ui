import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Ban,
  BarChart3,
  Bitcoin,
  CandlestickChart,
  ChevronDown,
  Landmark,
  Layers,
  LineChart,
  Loader2,
  PieChart,
  PiggyBank,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Umbrella,
  Undo2,
} from 'lucide-react'
import EmptyState from '@/components/ui/EmptyState'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { apiFetch } from '@/lib/api'
import { haptic, notifyError, notifySuccess } from '@/lib/feedback'
import { sumMoney } from '@/lib/finance-core'
import {
  INVESTMENT_KINDS,
  investmentKindLabel,
  netWorth,
  summarizePortfolio,
} from '@/lib/portfolio'

const NO_ACCOUNT = 'none'

// Icono propio de cada tipo de inversión (el selector no lo puede adivinar
// por el nombre y pondría tres puntos en todos).
const KIND_ICONS = {
  fund: { Icon: PieChart, tone: 'emerald' },
  etf: { Icon: BarChart3, tone: 'sky' },
  stock: { Icon: CandlestickChart, tone: 'violet' },
  crypto: { Icon: Bitcoin, tone: 'orange' },
  deposit: { Icon: PiggyBank, tone: 'pink' },
  pension: { Icon: Umbrella, tone: 'teal' },
  other: { Icon: Layers, tone: 'amber' },
}

const kindOptionIcon = (option) => KIND_ICONS[option.value] || null

// En las cuentas se usa el icono normal del selector; solo «Ninguna» lleva uno
// propio para que se distinga de las cuentas.
const accountOptionIcon = (option) =>
  option.value === NO_ACCOUNT ? { Icon: Ban, tone: 'rose' } : null

function todayKey() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function money(value) {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    useGrouping: 'always',
  }).format(Number(value || 0))
}

function signedMoney(value) {
  const amount = Number(value || 0)
  return (amount > 0 ? '+' : amount < 0 ? '−' : '') + money(Math.abs(amount))
}

const dateFormatter = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const shortDateFormatter = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
})
/** «26 dic» si es de este año; «26 dic 2025» si no. */
function formatDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return value || ''
  const date = new Date(`${value}T00:00:00`)
  return String(value).startsWith(todayKey().slice(0, 4))
    ? shortDateFormatter.format(date)
    : dateFormatter.format(date)
}

function gainTone(value) {
  const amount = Number(value || 0)
  if (amount > 0) return 'text-emerald-300'
  if (amount < 0) return 'text-rose-300'
  return 'text-slate-300'
}

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-3 text-slate-100 outline-none focus:border-emerald-400'
const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-50'
const ghostButton =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50'

async function send(method, body) {
  const response = await apiFetch('/api/patrimonio', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok)
    throw new Error(result.error || 'No se pudo guardar el cambio.')
  return result
}

function AccountField({ accounts, value, onChange, label, help }) {
  return (
    <label className="block text-sm text-slate-300">
      {label}
      <FinanceSelect
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full"
        optionIcon={accountOptionIcon}
      >
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name} · {money(account.balance)}
          </option>
        ))}
        <option value={NO_ACCOUNT}>Ninguna, no tocar mis cuentas</option>
      </FinanceSelect>
      {help && (
        <span className="mt-1 block text-xs leading-5 text-slate-400">
          {help}
        </span>
      )}
    </label>
  )
}

function AmountField({ label, value, onChange, required = true, id }) {
  return (
    <label className="block text-sm text-slate-300" htmlFor={id}>
      {label}
      <input
        id={id}
        required={required}
        type="number"
        min="0.01"
        step="0.01"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0,00"
        className={fieldClass + ' text-lg font-semibold tabular-nums'}
      />
    </label>
  )
}

function SummaryRow({ icon: Icon, label, value, tone }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] py-3 text-sm">
      <span className="flex items-center gap-2.5 text-slate-300">
        <span
          className={
            'flex h-8 w-8 items-center justify-center rounded-lg ' + tone
          }
        >
          <Icon className="h-4 w-4" strokeWidth={1.8} />
        </span>
        {label}
      </span>
      <span className="font-semibold tabular-nums text-slate-100">
        {money(value)}
      </span>
    </div>
  )
}

function NewInvestmentForm({ accounts, onDone, onCancel }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState('fund')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayKey())
  const [accountId, setAccountId] = useState(accounts[0]?.id || NO_ACCOUNT)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const created = await send('POST', {
        resource: 'investments',
        name,
        kind,
      })
      if (Number(amount) > 0) {
        await send('POST', {
          resource: 'investment-movements',
          investmentId: created.id,
          kind: 'contribution',
          amount: Number(amount),
          occurredOn: date,
          accountId: accountId === NO_ACCOUNT ? null : accountId,
          idempotencyKey: crypto.randomUUID(),
        })
      }
      notifySuccess('Inversión añadida')
      onDone()
    } catch (err) {
      notifyError()
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="finance-drop-in space-y-4 rounded-2xl border border-emerald-400/20 bg-slate-900 p-4"
    >
      <h3 className="text-sm font-semibold text-slate-100">Nueva inversión</h3>
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <label className="block text-sm text-slate-300">
          Nombre
          <input
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Fondo indexado"
            className={fieldClass}
          />
        </label>
        <label className="block text-sm text-slate-300">
          Tipo
          <FinanceSelect
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            className="mt-1.5 w-full"
            optionIcon={kindOptionIcon}
          >
            {INVESTMENT_KINDS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </FinanceSelect>
        </label>
        <AmountField
          id="new-investment-amount"
          label="¿Cuánto metiste? (opcional)"
          value={amount}
          onChange={setAmount}
          required={false}
        />
        <label className="block text-sm text-slate-300">
          Fecha
          <FinanceDatePicker
            required
            max={todayKey()}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={fieldClass}
            type="date"
          />
        </label>
        {Number(amount) > 0 && (
          <div className="md:col-span-2">
            <AccountField
              accounts={accounts}
              value={accountId}
              onChange={setAccountId}
              label="¿De qué cuenta salió el dinero?"
              help="Se descuenta de esa cuenta para no contarlo dos veces. Elige «Ninguna» si ya lo tenías invertido antes de usar la app."
            />
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Guardar inversión
        </button>
        <button type="button" onClick={onCancel} className={ghostButton}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function InvestmentAction({ investment, mode, accounts, onDone, onCancel }) {
  const [amount, setAmount] = useState(
    mode === 'value' ? String(investment.currentValue || '') : '',
  )
  const [date, setDate] = useState(todayKey())
  const [accountId, setAccountId] = useState(accounts[0]?.id || NO_ACCOUNT)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isValue = mode === 'value'

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (isValue) {
        await send('PATCH', {
          resource: 'investments',
          id: investment.id,
          currentValue: Number(amount || 0),
        })
        notifySuccess('Valor actualizado')
      } else {
        await send('POST', {
          resource: 'investment-movements',
          investmentId: investment.id,
          kind: mode,
          amount: Number(amount),
          occurredOn: date,
          accountId: accountId === NO_ACCOUNT ? null : accountId,
          idempotencyKey: crypto.randomUUID(),
        })
        notifySuccess(
          mode === 'contribution' ? 'Dinero añadido' : 'Retirada guardada',
        )
      }
      onDone()
    } catch (err) {
      notifyError()
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="finance-drop-in mt-3 space-y-3 rounded-xl border border-white/[0.08] bg-slate-950/60 p-3"
    >
      <div className="grid gap-3 md:grid-cols-2 [&>*]:min-w-0">
        {isValue ? (
          <label className="block text-sm text-slate-300 md:col-span-2">
            ¿Cuánto vale hoy?
            <input
              required
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={fieldClass + ' text-lg font-semibold tabular-nums'}
            />
            <span className="mt-1 block text-xs leading-5 text-slate-400">
              Míralo en tu banco o app de inversión y escríbelo aquí.
            </span>
          </label>
        ) : (
          <>
            <AmountField
              id={'investment-amount-' + investment.id}
              label={
                mode === 'contribution' ? '¿Cuánto metes?' : '¿Cuánto sacas?'
              }
              value={amount}
              onChange={setAmount}
            />
            <label className="block text-sm text-slate-300">
              Fecha
              <FinanceDatePicker
                required
                max={todayKey()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={fieldClass}
                type="date"
              />
            </label>
            <div className="md:col-span-2">
              <AccountField
                accounts={accounts}
                value={accountId}
                onChange={setAccountId}
                label={
                  mode === 'contribution'
                    ? '¿De qué cuenta sale?'
                    : '¿A qué cuenta llega?'
                }
              />
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Guardar
        </button>
        <button type="button" onClick={onCancel} className={ghostButton}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function InvestmentCard({ investment, accounts, onChanged }) {
  const confirm = useConfirmationDialog()
  const [mode, setMode] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const accountName = (id) =>
    accounts.find((account) => account.id === id)?.name || 'una cuenta'

  async function removeInvestment() {
    const approved = await confirm({
      title: '¿Borrar esta inversión?',
      description: `Se borrará «${investment.name}» con todos sus movimientos. Lo que se descontó o sumó en tus cuentas se anulará y los saldos se recalcularán.`,
      confirmLabel: 'Borrar inversión',
      cancelLabel: 'Cancelar',
    })
    if (!approved) return
    setBusy('delete')
    try {
      await send('DELETE', { resource: 'investments', id: investment.id })
      haptic('success')
      onChanged()
    } catch (err) {
      notifyError(err.message)
    } finally {
      setBusy('')
    }
  }

  async function removeMovement(movement) {
    const approved = await confirm({
      title: '¿Borrar este movimiento?',
      description: `Se borrará ${movement.kind === 'contribution' ? 'la aportación' : 'la retirada'} de ${money(movement.amount)}. Si salió o llegó a una cuenta, ese movimiento también se anulará.`,
      confirmLabel: 'Borrar movimiento',
      cancelLabel: 'Cancelar',
    })
    if (!approved) return
    setBusy(movement.id)
    try {
      await send('DELETE', {
        resource: 'investment-movements',
        id: movement.id,
      })
      haptic('success')
      onChanged()
    } catch (err) {
      notifyError(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <article className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-100">
            {investment.name}
          </p>
          <p className="text-xs text-slate-400">
            {investmentKindLabel(investment.kind)} · Metido{' '}
            {money(investment.invested)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-semibold tabular-nums text-slate-100">
            {money(investment.currentValue)}
          </p>
          <p className={'text-xs tabular-nums ' + gainTone(investment.gain)}>
            {signedMoney(investment.gain)}
            {investment.gainPercent != null &&
              ` (${investment.gainPercent > 0 ? '+' : ''}${investment.gainPercent.toLocaleString('es-ES')} %)`}
          </p>
        </div>
      </div>
      {investment.valueUpdatedOn && (
        <p className="mt-1 text-[11px] text-slate-400">
          Valor actualizado el {formatDate(investment.valueUpdatedOn)}
        </p>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          className={ghostButton + ' px-2'}
          onClick={() => setMode(mode === 'contribution' ? '' : 'contribution')}
          aria-expanded={mode === 'contribution'}
        >
          Meter dinero
        </button>
        <button
          type="button"
          className={ghostButton + ' px-2'}
          onClick={() => setMode(mode === 'withdrawal' ? '' : 'withdrawal')}
          aria-expanded={mode === 'withdrawal'}
        >
          Sacar dinero
        </button>
        <button
          type="button"
          className={ghostButton + ' px-2'}
          onClick={() => setMode(mode === 'value' ? '' : 'value')}
          aria-expanded={mode === 'value'}
        >
          Nuevo valor
        </button>
      </div>
      {mode && (
        <InvestmentAction
          key={mode}
          investment={investment}
          mode={mode}
          accounts={accounts}
          onCancel={() => setMode('')}
          onDone={() => {
            setMode('')
            onChanged()
          }}
        />
      )}
      <div className="mt-3 border-t border-white/[0.06] pt-2">
        <div className="flex items-center gap-2">
          {investment.movements.length > 0 ? (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              className="flex min-h-10 flex-1 items-center justify-between text-xs font-medium text-slate-300"
            >
              {investment.movements.length}{' '}
              {investment.movements.length === 1 ? 'movimiento' : 'movimientos'}
              <ChevronDown
                className={
                  'h-4 w-4 transition-transform ' + (open ? 'rotate-180' : '')
                }
              />
            </button>
          ) : (
            <span className="flex-1 text-xs text-slate-400">
              Sin movimientos
            </span>
          )}
          <button
            type="button"
            onClick={() => void removeInvestment()}
            disabled={busy === 'delete'}
            aria-label={'Borrar ' + investment.name}
            title="Borrar inversión"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
          >
            {busy === 'delete' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </button>
        </div>
        {open && investment.movements.length > 0 && (
          <ul className="space-y-1">
            {investment.movements.map((movement) => (
              <li
                key={movement.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="min-w-0 truncate text-slate-400">
                  {formatDate(movement.occurredOn)} ·{' '}
                  {movement.kind === 'contribution' ? 'Metido' : 'Sacado'}
                  {movement.accountId
                    ? (movement.kind === 'contribution' ? ' desde ' : ' a ') +
                      accountName(movement.accountId)
                    : ''}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span
                    className={
                      'tabular-nums ' +
                      (movement.kind === 'contribution'
                        ? 'text-slate-100'
                        : 'text-amber-200')
                    }
                  >
                    {movement.kind === 'contribution' ? '+' : '−'}
                    {money(movement.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void removeMovement(movement)}
                    disabled={busy === movement.id}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                    aria-label="Borrar movimiento"
                    title="Borrar movimiento"
                  >
                    {busy === movement.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

function NewResaleForm({ accounts, onDone, onCancel }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [expected, setExpected] = useState('')
  const [date, setDate] = useState(todayKey())
  const [accountId, setAccountId] = useState(accounts[0]?.id || NO_ACCOUNT)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await send('POST', {
        resource: 'resale',
        name,
        purchasePrice: Number(price),
        expectedPrice: expected === '' ? null : Number(expected),
        purchasedOn: date,
        accountId: accountId === NO_ACCOUNT ? null : accountId,
        idempotencyKey: crypto.randomUUID(),
      })
      notifySuccess('Compra guardada')
      onDone()
    } catch (err) {
      notifyError()
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="finance-drop-in space-y-4 rounded-2xl border border-emerald-400/20 bg-slate-900 p-4"
    >
      <h3 className="text-sm font-semibold text-slate-100">
        Compré algo para revender
      </h3>
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <label className="block text-sm text-slate-300 md:col-span-2">
          ¿Qué compraste?
          <input
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. iPhone 12"
            className={fieldClass}
          />
        </label>
        <AmountField
          id="resale-purchase-price"
          label="¿Cuánto te costó?"
          value={price}
          onChange={setPrice}
        />
        <AmountField
          id="resale-expected-price"
          label="¿Por cuánto quieres venderlo? (opcional)"
          value={expected}
          onChange={setExpected}
          required={false}
        />
        <label className="block text-sm text-slate-300">
          Fecha de compra
          <FinanceDatePicker
            required
            max={todayKey()}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={fieldClass}
            type="date"
          />
        </label>
        <AccountField
          accounts={accounts}
          value={accountId}
          onChange={setAccountId}
          label="¿Con qué cuenta pagaste?"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Guardar compra
        </button>
        <button type="button" onClick={onCancel} className={ghostButton}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function SellForm({ item, accounts, onDone, onCancel }) {
  const [price, setPrice] = useState(
    item.expectedPrice ? String(item.expectedPrice) : '',
  )
  const [date, setDate] = useState(todayKey())
  const [accountId, setAccountId] = useState(
    item.purchaseAccountId &&
      accounts.some((account) => account.id === item.purchaseAccountId)
      ? item.purchaseAccountId
      : accounts[0]?.id || NO_ACCOUNT,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const profit =
    Number(price) > 0 ? sumMoney([Number(price), -item.purchasePrice]) : null

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await send('POST', {
        resource: 'resale',
        action: 'sell',
        id: item.id,
        salePrice: Number(price),
        soldOn: date,
        accountId: accountId === NO_ACCOUNT ? null : accountId,
      })
      notifySuccess('Venta guardada')
      onDone()
    } catch (err) {
      notifyError()
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="finance-drop-in mt-3 space-y-3 rounded-xl border border-white/[0.08] bg-slate-950/60 p-3"
    >
      <div className="grid gap-3 md:grid-cols-2 [&>*]:min-w-0">
        <AmountField
          id={'sale-price-' + item.id}
          label="¿Por cuánto lo vendiste?"
          value={price}
          onChange={setPrice}
        />
        <label className="block text-sm text-slate-300">
          Fecha de venta
          <FinanceDatePicker
            required
            min={item.purchasedOn}
            max={todayKey()}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={fieldClass}
            type="date"
          />
        </label>
        <div className="md:col-span-2">
          <AccountField
            accounts={accounts}
            value={accountId}
            onChange={setAccountId}
            label="¿A qué cuenta llegó el dinero?"
          />
        </div>
      </div>
      {profit != null && (
        <p className={'text-sm font-medium ' + gainTone(profit)}>
          {profit >= 0 ? 'Ganas ' : 'Pierdes '}
          {money(Math.abs(profit))}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Guardar venta
        </button>
        <button type="button" onClick={onCancel} className={ghostButton}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

function ResaleRow({ item, accounts, onChanged }) {
  const confirm = useConfirmationDialog()
  const [selling, setSelling] = useState(false)
  const [busy, setBusy] = useState('')
  const sold = item.status === 'sold'

  async function remove() {
    const approved = await confirm({
      title: '¿Borrar este artículo?',
      description: `Se borrará «${item.name}». La compra y la venta que se registraron en tus cuentas se anularán y los saldos se recalcularán.`,
      confirmLabel: 'Borrar artículo',
      cancelLabel: 'Cancelar',
    })
    if (!approved) return
    setBusy('delete')
    try {
      await send('DELETE', { resource: 'resale', id: item.id })
      haptic('success')
      onChanged()
    } catch (err) {
      notifyError(err.message)
    } finally {
      setBusy('')
    }
  }

  async function undoSale() {
    const approved = await confirm({
      title: '¿Deshacer la venta?',
      description: `«${item.name}» volverá a estar sin vender. Si el dinero entró en una cuenta, ese ingreso se anulará.`,
      confirmLabel: 'Deshacer venta',
      cancelLabel: 'Cancelar',
    })
    if (!approved) return
    setBusy('undo')
    try {
      await send('POST', {
        resource: 'resale',
        action: 'undo_sale',
        id: item.id,
      })
      haptic('success')
      onChanged()
    } catch (err) {
      notifyError(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <article className="border-t border-white/[0.06] px-4 py-3.5 first:border-t-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-100">
            {item.name}
          </p>
          <p className="truncate text-xs text-slate-400">
            Compra {money(item.purchasePrice)}
            {sold
              ? ` · Venta ${money(item.salePrice)} · ${formatDate(item.soldOn)}`
              : item.expectedPrice
                ? ` · Quieres ${money(item.expectedPrice)}`
                : ` · ${formatDate(item.purchasedOn)}`}
          </p>
        </div>
        {sold ? (
          <span
            className={
              'shrink-0 text-sm font-semibold tabular-nums ' +
              gainTone(item.profit)
            }
          >
            {signedMoney(item.profit)}
          </span>
        ) : (
          <span className="shrink-0 rounded-lg bg-amber-400/10 px-2 py-1 text-[11px] font-medium text-amber-200">
            Sin vender
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {sold ? (
          <button
            type="button"
            className={ghostButton}
            onClick={() => void undoSale()}
            disabled={busy === 'undo'}
          >
            {busy === 'undo' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Undo2 className="h-3.5 w-3.5" />
            )}
            Deshacer venta
          </button>
        ) : (
          <button
            type="button"
            className={ghostButton}
            onClick={() => setSelling(!selling)}
            aria-expanded={selling}
          >
            Lo vendí
          </button>
        )}
        <button
          type="button"
          className={ghostButton + ' hover:text-rose-300'}
          onClick={() => void remove()}
          disabled={busy === 'delete'}
          aria-label={'Borrar ' + item.name}
          title="Borrar artículo"
        >
          {busy === 'delete' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
      {selling && !sold && (
        <SellForm
          item={item}
          accounts={accounts}
          onCancel={() => setSelling(false)}
          onDone={() => {
            setSelling(false)
            onChanged()
          }}
        />
      )}
    </article>
  )
}

export default function Patrimonio() {
  const [accounts, setAccounts] = useState([])
  const [portfolio, setPortfolio] = useState({
    investments: [],
    resaleItems: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('investments')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const [accountsResponse, portfolioResponse] = await Promise.all([
        apiFetch('/api/cuentas', { cache: 'no-store' }),
        apiFetch('/api/patrimonio', { cache: 'no-store' }),
      ])
      const [accountRows, portfolioData] = await Promise.all([
        accountsResponse.json(),
        portfolioResponse.json(),
      ])
      if (!accountsResponse.ok)
        throw new Error(
          accountRows.error || 'No se pudieron cargar las cuentas.',
        )
      if (!portfolioResponse.ok)
        throw new Error(
          portfolioData.error || 'No se pudo cargar tu patrimonio.',
        )
      setAccounts(
        (accountRows || []).filter(
          (account) =>
            account.isActive !== false &&
            String(account.currencyCode || 'EUR').trim() === 'EUR',
        ),
      )
      setPortfolio({
        investments: portfolioData.investments || [],
        resaleItems: portfolioData.resaleItems || [],
      })
    } catch (err) {
      setError(err.message || 'No se pudo cargar tu patrimonio.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const month = todayKey().slice(0, 7)
  const summary = useMemo(
    () => summarizePortfolio(portfolio, month),
    [portfolio, month],
  )
  const accountsTotal = useMemo(
    () => sumMoney(accounts, (account) => account.balance || 0),
    [accounts],
  )
  const total = netWorth(accountsTotal, summary)
  const inStock = portfolio.resaleItems.filter(
    (item) => item.status === 'in_stock',
  )
  const sold = portfolio.resaleItems.filter((item) => item.status === 'sold')

  function changed() {
    setAdding(false)
    void load()
  }

  const tabs = [
    { id: 'investments', label: 'Inversiones', icon: LineChart },
    { id: 'resale', label: 'Compraventa', icon: ShoppingBag },
  ]

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 pb-8">
      <header className="flex items-start justify-between gap-3">
        <p className="max-w-xl text-[13px] leading-6 text-slate-400">
          Todo lo que tienes: el dinero de tus cuentas, lo que tienes invertido
          y las cosas que compraste para revender.
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true)
            void load()
          }}
          disabled={loading}
          aria-label="Actualizar"
          title="Actualizar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />
        </button>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/20 bg-rose-500/[0.06] px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </p>
      )}

      <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4 sm:p-5">
        <p className="text-xs font-medium text-slate-400">Mi patrimonio</p>
        {loading ? (
          <div className="mt-2 h-9 w-40 animate-pulse rounded-lg bg-slate-800" />
        ) : (
          <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-50">
            {money(total)}
          </p>
        )}
        <div className="mt-3">
          <SummaryRow
            icon={Landmark}
            label="Cuentas"
            value={accountsTotal}
            tone="bg-sky-500/15 text-sky-300"
          />
          <SummaryRow
            icon={LineChart}
            label="Inversiones"
            value={summary.investmentsValue}
            tone="bg-emerald-500/15 text-emerald-300"
          />
          <SummaryRow
            icon={ShoppingBag}
            label="Cosas por vender"
            value={summary.stockValue}
            tone="bg-amber-500/15 text-amber-300"
          />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Partes del patrimonio"
        className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-slate-900 p-1"
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id)
              setAdding(false)
            }}
            className={
              'flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium ' +
              (tab === id
                ? 'bg-slate-800 text-slate-50'
                : 'text-slate-400 hover:text-slate-200')
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'investments' ? (
        <section aria-label="Inversiones" className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-900 p-3">
              <p className="text-xs text-slate-400">Metido</p>
              <p className="text-base font-semibold tabular-nums text-slate-100">
                {money(summary.investmentsInvested)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-900 p-3">
              <p className="text-xs text-slate-400">Ganado o perdido</p>
              <p
                className={
                  'text-base font-semibold tabular-nums ' +
                  gainTone(summary.investmentsGain)
                }
              >
                {signedMoney(summary.investmentsGain)}
              </p>
            </div>
          </div>
          {adding ? (
            <NewInvestmentForm
              accounts={accounts}
              onCancel={() => setAdding(false)}
              onDone={changed}
            />
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={primaryButton + ' w-full'}
            >
              <Plus className="h-4 w-4" />
              Nueva inversión
            </button>
          )}
          {!loading && portfolio.investments.length === 0 && !adding && (
            <EmptyState
              icon={LineChart}
              title="Todavía no tienes inversiones"
              description="Añade un fondo, acciones, cripto o un depósito para ver cuánto vale y cuánto ganas."
            />
          )}
          {portfolio.investments.map((investment) => (
            <InvestmentCard
              key={investment.id}
              investment={investment}
              accounts={accounts}
              onChanged={changed}
            />
          ))}
          <p className="text-xs leading-5 text-slate-400">
            El valor lo pones tú: actualízalo cuando lo mires en tu banco o app
            de inversión. Esta pantalla solo te ayuda a llevar la cuenta; no es
            una recomendación de inversión.
          </p>
        </section>
      ) : (
        <section aria-label="Compraventa" className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-900 p-3">
              <p className="text-xs text-slate-400">Este mes</p>
              <p
                className={
                  'text-base font-semibold tabular-nums ' +
                  gainTone(summary.resaleProfitThisMonth)
                }
              >
                {signedMoney(summary.resaleProfitThisMonth)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-900 p-3">
              <p className="text-xs text-slate-400">Sin vender</p>
              <p className="text-base font-semibold tabular-nums text-slate-100">
                {summary.stockCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-900 p-3">
              <p className="text-xs text-slate-400">Ganado total</p>
              <p
                className={
                  'text-base font-semibold tabular-nums ' +
                  gainTone(summary.resaleProfit)
                }
              >
                {signedMoney(summary.resaleProfit)}
              </p>
            </div>
          </div>
          {adding ? (
            <NewResaleForm
              accounts={accounts}
              onCancel={() => setAdding(false)}
              onDone={changed}
            />
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={primaryButton + ' w-full'}
            >
              <Plus className="h-4 w-4" />
              Compré algo
            </button>
          )}
          {!loading && portfolio.resaleItems.length === 0 && !adding && (
            <EmptyState
              icon={ShoppingBag}
              title="Todavía no has registrado compras"
              description="Apunta lo que compras para revender y, cuando lo vendas, verás cuánto has ganado."
            />
          )}
          {inStock.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold text-slate-100">
                Sin vender · {money(summary.stockValue)}
              </h2>
              <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
                {inStock.map((item) => (
                  <ResaleRow
                    key={item.id}
                    item={item}
                    accounts={accounts}
                    onChanged={changed}
                  />
                ))}
              </div>
            </div>
          )}
          {sold.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold text-slate-100">
                Vendidos · {sold.length}
              </h2>
              <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
                {sold.map((item) => (
                  <ResaleRow
                    key={item.id}
                    item={item}
                    accounts={accounts}
                    onChanged={changed}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  )
}
