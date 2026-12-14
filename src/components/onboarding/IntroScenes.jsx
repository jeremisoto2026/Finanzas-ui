import { useEffect, useRef, useState } from 'react'
import {
  BellRing,
  Car,
  Check,
  Coffee,
  House,
  Landmark,
  PenLine,
  Repeat,
  ShoppingBasket,
  Target,
  UtensilsCrossed,
} from 'lucide-react'

// Escenas animadas de la presentación. Todo es decorativo (aria-hidden): el
// texto de cada pantalla ya explica lo mismo. Con «reducir movimiento» cada
// escena se queda quieta en su estado final.

export function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

const eurFormat = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
})
/** Céntimos enteros a texto en euros. */
export const euros = (cents) => eurFormat.format(Math.round(cents) / 100)

function useCountUp(target, duration = 900, delay = 0) {
  const [value, setValue] = useState(() =>
    prefersReducedMotion() ? target : 0,
  )
  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target)
      return undefined
    }
    let frame = 0
    let start = 0
    const timer = window.setTimeout(() => {
      const tick = (now) => {
        if (!start) start = now
        const t = Math.min(1, (now - start) / duration)
        const eased = 1 - Math.pow(1 - t, 3)
        setValue(Math.round(target * eased))
        if (t < 1) frame = window.requestAnimationFrame(tick)
      }
      frame = window.requestAnimationFrame(tick)
    }, delay)
    return () => {
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frame)
    }
  }, [target, duration, delay])
  return value
}

/** Avanza por las fases 0..count-1 y vuelve a empezar. */
function useLoopPhase(durations) {
  const [phase, setPhase] = useState(() =>
    prefersReducedMotion() ? durations.length - 1 : 0,
  )
  const durationsRef = useRef(durations)
  useEffect(() => {
    if (prefersReducedMotion()) return undefined
    const timer = window.setTimeout(
      () => setPhase((current) => (current + 1) % durationsRef.current.length),
      durationsRef.current[phase],
    )
    return () => window.clearTimeout(timer)
  }, [phase])
  return phase
}

const CAROUSEL = [
  { Icon: ShoppingBasket, tone: 'emerald' },
  { Icon: UtensilsCrossed, tone: 'amber' },
  { Icon: Car, tone: 'rose' },
  { Icon: House, tone: 'orange' },
  { Icon: Coffee, tone: 'yellow' },
]

/** Bienvenida: discos de categorías que giran despacio alrededor del centro. */
export function CategoryCarousel() {
  const [center, setCenter] = useState(0)
  useEffect(() => {
    if (prefersReducedMotion()) return undefined
    const timer = window.setInterval(
      () => setCenter((current) => (current + 1) % CAROUSEL.length),
      2200,
    )
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="intro-carousel" aria-hidden="true">
      {CAROUSEL.map(({ Icon, tone }, index) => {
        const n = CAROUSEL.length
        let offset = (index - center + n) % n
        if (offset > n / 2) offset -= n
        return (
          <span
            key={index}
            className="intro-disc"
            style={{ '--offset': offset, '--abs': Math.abs(offset) }}
          >
            <span className={'intro-disc-tint intro-tone-' + tone}>
              <Icon className="h-12 w-12" strokeWidth={1.6} />
            </span>
          </span>
        )
      })}
    </div>
  )
}

const RING_NODES = [
  { at: 0.04, Icon: Target, label: 'objetivos' },
  { at: 0.37, Icon: ShoppingBasket, label: 'categorías' },
  { at: 0.7, Icon: PenLine, label: 'forma de apuntar' },
]

/**
 * «Preparando tu plan»: un arco recorre el anillo y enciende cada respuesta.
 * Llama a `onDone` al terminar.
 */
export function PlanBuildingRing({ onDone }) {
  const reduced = prefersReducedMotion()
  const [progress, setProgress] = useState(0)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const duration = reduced ? 900 : 3600
    let frame = 0
    let start = 0
    const tick = (now) => {
      if (!start) start = now
      const t = Math.min(1, (now - start) / duration)
      // Avanza más despacio al pasar por cada respuesta.
      setProgress(t - (Math.sin(t * Math.PI * 6) / (Math.PI * 6)) * 0.9)
      if (t < 1) frame = window.requestAnimationFrame(tick)
      else doneRef.current?.()
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [reduced])

  const radius = 112
  const length = 2 * Math.PI * radius
  const current = RING_NODES.filter((node) => progress >= node.at).at(-1)
  const finished = progress >= 0.999

  return (
    <div className="intro-ring" aria-hidden="true">
      <svg viewBox="0 0 280 280" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="intro-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3ecf8e" />
            <stop offset="1" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <circle
          cx="140"
          cy="140"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="2"
          strokeDasharray="3 7"
        />
        <circle
          cx="140"
          cy="140"
          r={radius}
          fill="none"
          stroke="url(#intro-ring-grad)"
          strokeWidth={finished ? 14 : 12}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - Math.min(1, progress))}
          className="intro-ring-arc"
        />
      </svg>
      {RING_NODES.map(({ at, Icon }) => {
        const angle = at * 2 * Math.PI - Math.PI / 2
        const reached = progress >= at
        const active = current?.at === at && !finished
        return (
          <span
            key={at}
            className={
              'intro-ring-node ' +
              (reached ? 'is-reached ' : '') +
              (active ? 'is-active' : '')
            }
            style={{
              left: 50 + (Math.cos(angle) * radius * 100) / 280 + '%',
              top: 50 + (Math.sin(angle) * radius * 100) / 280 + '%',
            }}
          >
            <Icon className="h-6 w-6" strokeWidth={2} />
          </span>
        )
      })}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-14 text-center">
        {finished ? (
          <div key="done" className="intro-fade-up">
            <span className="intro-done-check mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-400 text-slate-950">
              <Check className="h-6 w-6" strokeWidth={3} />
            </span>
            <p className="text-2xl font-semibold tracking-tight text-white">
              Tu plan
              <br />
              <span className="text-emerald-300">está listo</span>
            </p>
          </div>
        ) : (
          <p
            key={current?.label || 'start'}
            className="intro-fade-up text-lg font-semibold leading-snug text-white"
          >
            Analizando tus
            <br />
            <span className="text-emerald-300">
              {current?.label || 'respuestas'}
            </span>
          </p>
        )}
      </div>
    </div>
  )
}

/** Paso 1: el aviso del banco se convierte en un movimiento por revisar. */
export function BankNoticeScene() {
  const phase = useLoopPhase([700, 1500, 1700, 2200])
  return (
    <div className="intro-phone" aria-hidden="true">
      <div className="flex items-center justify-between px-6 pt-4 text-[11px] font-medium text-slate-500">
        <span className="tabular-nums">09:41</span>
        <span className="h-1.5 w-12 rounded-full bg-white/10" />
      </div>
      <div className="space-y-3 px-3 pt-5">
        <div
          className={
            'intro-notice flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-[#181d25]/95 p-3 shadow-2xl ' +
            (phase >= 1 ? 'is-in' : '')
          }
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
            <Landmark className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-200">Tu banco</span>
              ahora
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-slate-300">
              Pago con tarjeta en MERCADONA por 23,40 EUR
            </span>
          </span>
        </div>
        <div
          className={
            'intro-movement rounded-2xl border border-white/[0.08] bg-[#12161c] p-3 ' +
            (phase >= 2 ? 'is-in' : '')
          }
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/12 text-emerald-300">
              <ShoppingBasket className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-100">
                Mercadona
              </span>
              <span className="block text-xs text-slate-400">
                Supermercado · hoy
              </span>
            </span>
            <span className="text-sm font-semibold tabular-nums text-rose-300">
              −23,40 €
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span
              className={
                'rounded-full px-2.5 py-1 text-xs font-semibold transition-colors duration-300 ' +
                (phase >= 3
                  ? 'bg-emerald-400/10 text-emerald-300'
                  : 'bg-amber-400/10 text-amber-300')
              }
            >
              {phase >= 3 ? 'Registrado' : 'Por revisar'}
            </span>
            <span
              className={
                'intro-confirm inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ' +
                (phase >= 3 ? 'is-done' : '')
              }
            >
              {phase >= 3 ? (
                <>
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  Confirmado
                </>
              ) : (
                'Confirmar'
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

const BARS = [
  { Icon: ShoppingBasket, tone: 'emerald', cents: 31240, limit: 40000 },
  { Icon: UtensilsCrossed, tone: 'amber', cents: 14620, limit: 17000 },
  { Icon: Car, tone: 'rose', cents: 8800, limit: 15000 },
  { Icon: Repeat, tone: 'orange', cents: 4199, limit: 6000 },
]
const MAX_BAR = Math.max(...BARS.map((bar) => bar.limit))

function Bar({ bar, index, withLimit }) {
  const amount = useCountUp(bar.cents, 900, 150 + index * 90)
  const height = ((withLimit ? bar.limit : bar.cents) / MAX_BAR) * 100
  const pct = Math.round((bar.cents / bar.limit) * 100)
  const warn = withLimit && pct >= 80
  return (
    <div className="flex h-full flex-1 flex-col justify-end">
      <div className="relative" style={{ height: `max(${height}%, 5.75rem)` }}>
        {withLimit && <span className="intro-bar-limit" />}
        <span
          className={
            'intro-bar-fill intro-tone-' +
            (warn ? 'warn' : bar.tone) +
            (withLimit ? ' is-limited' : '')
          }
          style={{
            '--i': index,
            height: withLimit ? pct + '%' : '100%',
          }}
        />
        <span className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-1 text-center">
          <bar.Icon
            className={'h-5 w-5 intro-tone-text-' + (warn ? 'warn' : bar.tone)}
          />
          <span className="text-[13px] font-semibold tabular-nums text-white">
            {euros(amount).replace(/,\d\d/, '')}
          </span>
          {withLimit && (
            <span
              className={
                'text-xs font-medium tabular-nums ' +
                (warn ? 'text-amber-200' : 'text-slate-300')
              }
            >
              {pct} %
            </span>
          )}
        </span>
      </div>
    </div>
  )
}

/** Paso 2 y 3: gasto por categoría y, con límites, cuánto queda de cada uno. */
export function SpendingBarsScene({ withLimit = false }) {
  return (
    <div className="relative h-full w-full" aria-hidden="true">
      <div className="flex h-full items-end gap-3">
        {BARS.map((bar, index) => (
          <Bar key={index} bar={bar} index={index} withLimit={withLimit} />
        ))}
      </div>
      {withLimit && (
        <div className="intro-toast absolute inset-x-2 top-0 flex items-center gap-3 rounded-2xl border border-amber-300/20 bg-[#181d25] px-3 py-2.5 shadow-2xl">
          <BellRing className="h-[18px] w-[18px] shrink-0 text-amber-300" />
          <span className="text-[13px] leading-snug text-slate-200">
            Comer fuera: has usado el 86 % del límite del mes.
          </span>
        </div>
      )}
    </div>
  )
}

const AVAILABLE_ROWS = [
  { label: 'Saldo en tus cuentas', cents: 215000 },
  { label: 'Pagos fijos del mes', cents: -45000 },
  { label: 'Cuotas pendientes', cents: -8550 },
  { label: 'Reservas', cents: -20000 },
]
const AVAILABLE_TOTAL = AVAILABLE_ROWS.reduce((sum, row) => sum + row.cents, 0)

/** Paso 4: lo que de verdad se puede gastar, descontando lo comprometido. */
export function AvailableScene() {
  const total = useCountUp(AVAILABLE_TOTAL, 1000, 1150)
  return (
    <div
      className="w-full rounded-3xl border border-white/[0.08] bg-[#12161c] p-5"
      aria-hidden="true"
    >
      <ul className="space-y-3">
        {AVAILABLE_ROWS.map((row, index) => (
          <li
            key={row.label}
            className="intro-row flex items-center justify-between gap-3 text-sm"
            style={{ '--i': index }}
          >
            <span className={index === 0 ? 'text-slate-200' : 'text-slate-400'}>
              {index === 0 ? row.label : '− ' + row.label}
            </span>
            <span
              className={
                'font-semibold tabular-nums ' +
                (index === 0 ? 'text-slate-100' : 'text-rose-300')
              }
            >
              {euros(Math.abs(row.cents))}
            </span>
          </li>
        ))}
      </ul>
      <div
        className="intro-row mt-4 border-t border-white/[0.08] pt-4"
        style={{ '--i': 4 }}
      >
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          Puedes gastar de verdad
        </p>
        <p className="mt-1 text-[2.5rem] font-semibold leading-none tracking-tight tabular-nums text-emerald-300">
          {euros(total)}
        </p>
      </div>
    </div>
  )
}
