import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Layers,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Target,
  Wallet,
  XCircle,
} from 'lucide-react'
import { useAffordability } from '@/hooks/useAffordability'
import { evaluatePurchase, INSTALLMENT_CHOICES } from '@/lib/affordability'
import {
  dayLabel,
  joinNames,
  monthLabel,
  moneyFromCents,
  VERDICT_CHIPS,
  VERDICT_TITLES,
  verdictSummary,
} from '@/lib/affordability-text'
import { toCents } from '@/lib/finance-core'
import { setPageDraft, takePageDraft } from '@/lib/page-drafts'

const primaryButton =
  'finance-spring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-300 disabled:opacity-50'
const ghostButton =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] px-3 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50'
const card = 'rounded-2xl border border-white/[0.06] bg-slate-900 p-4'

const TONES = {
  bien: {
    box: 'border-emerald-400/30 bg-emerald-500/[0.08] text-emerald-300',
    chip: 'bg-emerald-500/15 text-emerald-300',
    bar: 'bg-emerald-400',
    text: 'text-emerald-300',
    Icon: CheckCircle2,
  },
  justo: {
    box: 'border-amber-400/30 bg-amber-500/[0.08] text-amber-300',
    chip: 'bg-amber-500/15 text-amber-300',
    bar: 'bg-amber-400',
    text: 'text-amber-300',
    Icon: AlertTriangle,
  },
  no: {
    box: 'border-rose-400/30 bg-rose-500/[0.08] text-rose-300',
    chip: 'bg-rose-500/15 text-rose-300',
    bar: 'bg-rose-400',
    text: 'text-rose-300',
    Icon: XCircle,
  },
}

function parseAmount(value) {
  try {
    const cents = toCents(String(value || '').trim())
    return cents > 0 && cents < 100000000000 ? cents : 0
  } catch {
    return 0
  }
}

function Choice({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        'inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm transition-colors ' +
        (active
          ? 'border-emerald-400/60 bg-emerald-400 font-semibold text-emerald-950'
          : 'border-white/[0.08] text-slate-300 hover:bg-slate-800')
      }
    >
      {children}
    </button>
  )
}

function Row({ icon: Icon, label, hint, cents, minus, tone, children }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span
        className={
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ' + tone
        }
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-200">{label}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
        {children}
      </div>
      <p className="shrink-0 text-sm font-medium tabular-nums text-slate-200">
        {minus && cents > 0 ? '− ' : ''}
        {moneyFromCents(cents)}
      </p>
    </div>
  )
}

function Option({ icon: Icon, title, hint, option, children }) {
  const tone = TONES[option.verdict]
  return (
    <div className="rounded-xl border border-white/[0.06] bg-slate-950 p-3">
      <div className="flex items-center gap-3">
        <span
          className={
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' +
            tone.chip
          }
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-100">{title}</p>
          <p className="text-xs text-slate-400">{hint}</p>
        </div>
        <div className="shrink-0 text-right">
          <span
            className={
              'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ' +
              tone.chip
            }
          >
            {VERDICT_CHIPS[option.verdict]}
          </span>
          <p className="mt-1 text-xs tabular-nums text-slate-400">
            {option.remainingCents < 0
              ? 'faltan ' + moneyFromCents(-option.remainingCents)
              : 'te quedan ' + moneyFromCents(option.remainingCents)}
          </p>
        </div>
      </div>
      {children}
    </div>
  )
}

function CushionEditor({ cents, onSave }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  if (!editing)
    return (
      <button
        type="button"
        onClick={() => {
          setValue(cents ? String(cents / 100) : '')
          setError('')
          setEditing(true)
        }}
        className="mt-0.5 min-h-8 text-xs font-medium text-emerald-400 hover:text-emerald-300"
      >
        {cents ? 'Cambiar' : 'Elegir un colchón'}
      </button>
    )
  const save = () => {
    const trimmed = value.trim()
    if (!trimmed) {
      onSave(0)
      setEditing(false)
      return
    }
    const parsed = parseAmount(trimmed)
    if (!parsed) {
      setError('Escribe un importe válido o déjalo vacío.')
      return
    }
    onSave(parsed)
    setEditing(false)
  }
  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label="Colchón de seguridad en euros"
          placeholder="200"
          className="min-h-10 w-full min-w-0 rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-slate-100 outline-none focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={save}
          className="min-h-10 shrink-0 rounded-xl bg-emerald-400 px-3 text-sm font-semibold text-emerald-950"
        >
          Guardar
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  )
}

export default function MeLoPuedoPermitir({ onNavigate, onAdd }) {
  const { base, loading, error, cushionCents, setCushionCents, reload } =
    useAffordability()
  const [draft] = useState(() => takePageDraft('affordability'))
  const [amountText, setAmountText] = useState(() =>
    draft?.amountCents ? String(draft.amountCents / 100) : '',
  )
  const [concept, setConcept] = useState(() => draft?.concept || '')
  const [checkedCents, setCheckedCents] = useState(
    () => draft?.amountCents || 0,
  )
  const [formError, setFormError] = useState('')
  const [installments, setInstallments] = useState(6)
  const [planMonths, setPlanMonths] = useState(3)
  const amountRef = useRef(null)
  const resultRef = useRef(null)

  const result = useMemo(
    () =>
      base && checkedCents > 0
        ? evaluatePurchase(base, checkedCents, { installments })
        : null,
    [base, checkedCents, installments],
  )

  useEffect(() => {
    if (!result) return
    resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    // Solo al pedir una comprobación nueva, no al cambiar los plazos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkedCents])

  const check = (event) => {
    event.preventDefault()
    const cents = parseAmount(amountText)
    if (!cents) {
      setFormError('Escribe cuánto cuesta, por ejemplo 300.')
      return
    }
    setFormError('')
    setCheckedCents(cents)
  }

  const reset = () => {
    setCheckedCents(0)
    setAmountText('')
    setConcept('')
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
    window.setTimeout(() => amountRef.current?.focus(), 0)
  }

  const label = concept.trim() || 'Esta compra'
  const plan = result?.plans.find((item) => item.months === planMonths)

  const createGoal = () => {
    if (!plan) return
    setPageDraft('reservation-goal', {
      name: concept.trim() || 'Mi compra',
      goalAmount: checkedCents / 100,
      goalDate: plan.targetDate,
    })
    onNavigate?.('Reservas')
  }

  const addExpense = () => {
    setPageDraft('expense', {
      monto: String(checkedCents / 100),
      concepto: concept.trim(),
    })
    onAdd?.('expense')
  }

  const obligations = base?.obligations
  const obligationNames = obligations
    ? joinNames(
        obligations.items
          .filter((item) => item.kind !== 'debt')
          .map((item) =>
            item.kind === 'installment' ? 'plazo de ' + item.title : item.title,
          ),
      )
    : ''
  const debtNames = obligations
    ? joinNames(
        obligations.items
          .filter((item) => item.kind === 'debt')
          .map((item) => item.title + ', ' + dayLabel(item.date)),
      )
    : ''
  const tone = result ? TONES[result.verdict] : null

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 pb-8">
      <header>
        <h1 className="text-2xl font-semibold text-slate-50">
          ¿Me lo puedo permitir?
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Comprueba cómo te afecta una compra antes de hacerla.
        </p>
      </header>

      <form onSubmit={check} className={card} noValidate>
        <label className="block text-xs font-medium text-slate-400">
          ¿Cuánto cuesta?
          <span className="relative mt-1.5 block">
            <input
              ref={amountRef}
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              placeholder="0,00"
              className="finance-amount-input w-full rounded-xl border border-white/10 bg-slate-950 py-3 pl-3.5 pr-10 text-3xl font-semibold tabular-nums text-slate-50 outline-none placeholder:text-slate-700 focus:border-emerald-400"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xl text-slate-500"
            >
              €
            </span>
          </span>
        </label>
        <label className="mt-3 block text-xs font-medium text-slate-400">
          ¿Qué es? <span className="text-slate-500">(opcional)</span>
          <input
            value={concept}
            maxLength={80}
            onChange={(event) => setConcept(event.target.value)}
            placeholder="Ej. Viaje a Roma"
            className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-3 text-base text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-400"
          />
        </label>
        {formError && (
          <p role="alert" className="mt-2 text-sm text-rose-300">
            {formError}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className={primaryButton + ' mt-4 w-full'}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Comprobar
        </button>
      </form>

      {loading && (
        <div role="status" className="space-y-3">
          <span className="sr-only">Calculando tu dinero libre…</span>
          <div className="finance-skeleton h-24 rounded-2xl" />
          <div className="finance-skeleton h-48 rounded-2xl" />
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/20 bg-rose-500/[0.06] p-4 text-sm text-rose-200"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-emerald-300"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Volver a cargar
          </button>
        </div>
      )}

      {base && base.accountCount === 0 && (
        <p className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4 text-sm text-slate-300">
          Para hacer el cálculo necesito saber cuánto dinero tienes. Añade tus
          cuentas en «Cuentas» y vuelve aquí.
        </p>
      )}

      {base && base.accountCount > 0 && result && (
        <>
          <section
            ref={resultRef}
            aria-live="polite"
            className={'scroll-mt-4 rounded-2xl border p-4 ' + tone.box}
          >
            <div className="flex items-start gap-3">
              <tone.Icon
                className="mt-0.5 h-6 w-6 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-50">
                  {VERDICT_TITLES[result.verdict]}
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  {verdictSummary(base, result)}
                </p>
              </div>
            </div>
            {result.shareOfFree !== null && result.remainingCents >= 0 && (
              <div className="mt-4">
                <p className="text-xs text-slate-400">
                  Esta compra usa el {Math.round(result.shareOfFree * 100)}% de
                  tu dinero libre
                </p>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={'h-full rounded-full ' + tone.bar}
                    style={{
                      width: Math.min(100, result.shareOfFree * 100) + '%',
                    }}
                  />
                </div>
              </div>
            )}
            {base.freeCents < 0 && (
              <p className="mt-3 rounded-xl bg-slate-950/60 px-3 py-2.5 text-sm text-slate-300">
                Aunque no lo compres, ya te faltan{' '}
                {moneyFromCents(-base.freeCents)} para cubrir lo que tienes
                previsto.
              </p>
            )}
            {result.verdict === 'justo' && (
              <p className="mt-3 rounded-xl bg-slate-950/60 px-3 py-2.5 text-sm text-slate-300">
                Si surge un gasto imprevisto, no tendrías margen.
              </p>
            )}
          </section>

          {result.options.length > 0 && (
            <section className={card} aria-labelledby="permitir-opciones">
              <h2
                id="permitir-opciones"
                className="text-sm font-semibold text-slate-100"
              >
                Otras formas de pagarlo
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Mira qué pasaría con cada opción.
              </p>
              <div className="mt-3 space-y-2">
                {result.options.map((option) => {
                  if (option.kind === 'wait')
                    return (
                      <Option
                        key="wait"
                        icon={CalendarDays}
                        option={option}
                        title="Esperar a la nómina"
                        hint={'Comprarlo a partir del ' + dayLabel(option.date)}
                      />
                    )
                  if (option.kind === 'installments')
                    return (
                      <Option
                        key="installments"
                        icon={Layers}
                        option={option}
                        title={
                          'En ' +
                          option.count +
                          ' plazos de ' +
                          moneyFromCents(option.installmentCents)
                        }
                        hint="Sin contar intereses. Este mes solo pagas el primero."
                      >
                        <div
                          className="mt-3 flex flex-wrap gap-2"
                          role="group"
                          aria-label="Número de plazos"
                        >
                          {INSTALLMENT_CHOICES.map((count) => (
                            <Choice
                              key={count}
                              active={installments === count}
                              onClick={() => setInstallments(count)}
                            >
                              {count} plazos
                            </Choice>
                          ))}
                        </div>
                      </Option>
                    )
                  return (
                    <Option
                      key="reserves"
                      icon={PiggyBank}
                      option={option}
                      title="Usar tus reservas"
                      hint={
                        'Quitarías dinero de ' +
                        joinNames(option.names.map((name) => '«' + name + '»'))
                      }
                    />
                  )
                })}
              </div>
            </section>
          )}

          {plan && (
            <section
              className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.08] p-4 text-emerald-300"
              aria-labelledby="permitir-plan"
            >
              <div className="flex items-start gap-3">
                <Target
                  className="mt-0.5 h-6 w-6 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2
                    id="permitir-plan"
                    className="text-base font-semibold text-slate-50"
                  >
                    Ahorra para conseguirlo
                  </h2>
                  <p className="mt-1 text-sm text-slate-300">
                    Si apartas{' '}
                    <b className="text-slate-50">
                      {moneyFromCents(plan.monthlyCents)} al mes
                    </b>
                    , lo tendrás a finales de{' '}
                    <b className="text-slate-50">
                      {monthLabel(plan.targetDate)}
                    </b>
                    .
                  </p>
                </div>
              </div>
              <div
                className="mt-3 flex flex-wrap gap-2"
                role="group"
                aria-label="Ritmo de ahorro"
              >
                {result.plans.map((item) => (
                  <Choice
                    key={item.months}
                    active={item.months === planMonths}
                    onClick={() => setPlanMonths(item.months)}
                  >
                    {moneyFromCents(item.monthlyCents)}/mes ·{' '}
                    {monthLabel(item.targetDate)}
                  </Choice>
                ))}
              </div>
              <button
                type="button"
                onClick={createGoal}
                className={primaryButton + ' mt-3 w-full'}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Crear meta «{concept.trim() || 'Mi compra'}»
              </button>
            </section>
          )}

          <section className={card} aria-labelledby="permitir-calculo">
            <h2
              id="permitir-calculo"
              className="text-sm font-semibold text-slate-100"
            >
              Cómo lo calculo{' '}
              <span className="font-normal text-slate-500">
                ·{' '}
                {base.byPayday
                  ? 'hasta el ' + dayLabel(base.horizon)
                  : 'hasta fin de mes'}
              </span>
            </h2>
            <div className="mt-1 divide-y divide-white/[0.05]">
              <Row
                icon={Wallet}
                label="Dinero en tus cuentas"
                hint={joinNames(base.accountNames)}
                cents={base.balanceCents}
                tone="bg-sky-500/15 text-sky-300"
              />
              {obligations.fixedCents + obligations.installmentCents > 0 && (
                <Row
                  icon={Receipt}
                  label="Pagos fijos y plazos que vencen"
                  hint={obligationNames}
                  cents={obligations.fixedCents + obligations.installmentCents}
                  minus
                  tone="bg-violet-500/15 text-violet-300"
                />
              )}
              {obligations.debtCents > 0 && (
                <Row
                  icon={Scale}
                  label="Deudas que vencen"
                  hint={debtNames}
                  cents={obligations.debtCents}
                  minus
                  tone="bg-amber-500/15 text-amber-300"
                />
              )}
              {base.reservedCents > 0 && (
                <Row
                  icon={PiggyBank}
                  label="Dinero apartado en reservas"
                  cents={base.reservedCents}
                  minus
                  tone="bg-rose-500/15 text-rose-300"
                />
              )}
              <Row
                icon={CalendarClock}
                label={
                  base.byPayday
                    ? 'Gasto normal hasta la nómina'
                    : 'Gasto normal hasta fin de mes'
                }
                hint={
                  base.dailyCents > 0
                    ? 'Unos ' +
                      moneyFromCents(base.dailyCents) +
                      ' al día, según tus gastos'
                    : 'Aún no hay gastos suficientes para estimarlo'
                }
                cents={base.normalCents}
                minus
                tone="bg-amber-500/15 text-amber-300"
              />
              <Row
                icon={ShieldCheck}
                label="Tu colchón de seguridad"
                hint={
                  base.cushionCents
                    ? 'Dinero que nunca cuento como libre'
                    : 'Dinero que nunca quieres tocar'
                }
                cents={base.cushionCents}
                minus
                tone="bg-slate-800 text-slate-300"
              >
                <CushionEditor cents={cushionCents} onSave={setCushionCents} />
              </Row>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <p className="text-sm font-medium text-slate-300">
                  Dinero libre de verdad
                </p>
                <p className="text-sm font-semibold tabular-nums text-slate-50">
                  {moneyFromCents(base.freeCents)}
                </p>
              </div>
              <Row
                icon={ShoppingCart}
                label={label}
                cents={result.amountCents}
                minus
                tone="bg-slate-800 text-slate-200"
              />
              <div className="flex items-center justify-between gap-3 py-3">
                <p className="text-sm font-semibold text-slate-100">
                  {result.remainingCents >= 0 ? 'Te quedaría' : 'Te faltaría'}
                </p>
                <p
                  className={'text-lg font-semibold tabular-nums ' + tone.text}
                >
                  {moneyFromCents(Math.abs(result.remainingCents))}
                </p>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={reset} className={ghostButton}>
              Probar otro importe
            </button>
            <button
              type="button"
              onClick={addExpense}
              className={result.verdict === 'no' ? ghostButton : primaryButton}
            >
              Apuntar el gasto
            </button>
          </div>
        </>
      )}

      <p className="text-center text-xs text-slate-500">
        Es un cálculo orientativo con tus datos. No es un consejo financiero.
      </p>
    </div>
  )
}
