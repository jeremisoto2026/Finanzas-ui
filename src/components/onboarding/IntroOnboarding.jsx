import { useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Bike,
  CalendarCheck,
  Car,
  ChartPie,
  Check,
  Fingerprint,
  Gauge,
  House,
  KeyRound,
  Keyboard,
  ListChecks,
  Mic,
  PenLine,
  PiggyBank,
  Repeat,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Ticket,
  TrendingDown,
  UtensilsCrossed,
  Wallet,
  Zap,
} from 'lucide-react'
import AnimatedLogo from '@/components/ui/AnimatedLogo'
import { haptic } from '@/lib/feedback'
import {
  INTRO_CATEGORIES,
  INTRO_GOALS,
  INTRO_METHODS,
  MAX_INTRO_CATEGORIES,
  buildIntroPlan,
  saveIntroState,
  toggleIntroCategory,
} from '@/lib/intro-onboarding'
import {
  AvailableScene,
  BankNoticeScene,
  CategoryCarousel,
  PlanBuildingRing,
  SpendingBarsScene,
} from '@/components/onboarding/IntroScenes'

const OPTION_LOOK = {
  saber: [ChartPie, 'emerald'],
  'gastar-menos': [Scissors, 'rose'],
  calma: [CalendarCheck, 'sky'],
  ahorrar: [PiggyBank, 'amber'],
  'comer-fuera': [UtensilsCrossed, 'amber'],
  supermercado: [ShoppingBasket, 'emerald'],
  suscripciones: [Repeat, 'orange'],
  ocio: [Ticket, 'rose'],
  compras: [Shirt, 'sky'],
  transporte: [Car, 'yellow'],
  casa: [House, 'orange'],
  pedidos: [Bike, 'lime'],
  automatico: [BellRing, 'emerald'],
  voz: [Mic, 'rose'],
  escribir: [Keyboard, 'sky'],
  rapido: [Zap, 'amber'],
}

const PLAN_ICONS = {
  bell: BellRing,
  mic: Mic,
  pen: PenLine,
  gauge: Gauge,
  chart: ChartPie,
  trend: TrendingDown,
  calendar: CalendarCheck,
  piggy: PiggyBank,
}

const QUESTIONS = {
  goal: {
    number: 1,
    Icon: Sparkles,
    title: ['¿Qué te gustaría ', 'conseguir', ' primero?'],
    hint: 'Elige una',
    options: INTRO_GOALS,
  },
  categories: {
    number: 2,
    Icon: Wallet,
    title: ['¿En qué se te va ', 'más dinero', '?'],
    hint: 'Elige hasta ' + MAX_INTRO_CATEGORIES,
    options: INTRO_CATEGORIES,
  },
  method: {
    number: 3,
    Icon: ListChecks,
    title: ['¿Cómo prefieres ', 'apuntar', ' tus gastos?'],
    hint: 'Elige una',
    options: INTRO_METHODS,
  },
}

const TOUR = [
  {
    title: ['Tus pagos se ', 'apuntan solos'],
    text: 'Cuando tu banco te avisa de un pago, Finanzas prepara el movimiento. Tú solo lo confirmas.',
    Scene: BankNoticeScene,
  },
  {
    title: ['Mira a dónde va tu ', 'dinero'],
    text: 'Cada gasto suma en su categoría. De un vistazo sabes qué se lleva más.',
    Scene: SpendingBarsScene,
  },
  {
    title: ['Pon límites y ', 'te avisamos'],
    text: 'Crea un presupuesto por categoría. Verás cuánto te queda y un aviso antes de pasarte.',
    Scene: () => <SpendingBarsScene withLimit />,
  },
  {
    title: ['Sabe lo que puedes ', 'gastar de verdad'],
    text: 'Finanzas descuenta los pagos fijos, las cuotas y lo que apartas, para que no te lleves sorpresas.',
    Scene: AvailableScene,
  },
]

const PRIVACY = [
  [KeyRound, 'No te pedimos las claves de tu banco.'],
  [ShieldCheck, 'Cada persona solo ve sus propios datos.'],
  [Sparkles, 'La IA es opcional y viene desactivada.'],
  [Fingerprint, 'Bloqueo con huella o con el PIN del móvil.'],
  [Check, 'Exporta o borra tus datos cuando quieras.'],
]

const FLOW = [
  'welcome',
  'goal',
  'categories',
  'method',
  'building',
  'plan',
  'tour',
  'privacy',
]

function Title({ parts, className = '' }) {
  return (
    <h1
      className={
        'text-balance text-[1.75rem] font-semibold leading-[1.15] tracking-[-0.025em] text-white ' +
        className
      }
    >
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="text-emerald-300">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </h1>
  )
}

function PrimaryButton({ children, disabled = false, onClick, icon = true }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="intro-primary app-login-press inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[16px] font-semibold"
    >
      {children}
      {icon && (
        <ArrowRight
          className="intro-primary-arrow h-5 w-5"
          aria-hidden="true"
        />
      )}
    </button>
  )
}

function StepRing({ number, total = 3 }) {
  const length = 2 * Math.PI * 11
  return (
    <span className="flex items-center gap-2 text-sm font-medium tabular-nums text-slate-400">
      <svg
        viewBox="0 0 28 28"
        className="h-7 w-7 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="14"
          cy="14"
          r="11"
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="3"
        />
        <circle
          cx="14"
          cy="14"
          r="11"
          fill="none"
          stroke={number === total ? '#3ecf8e' : '#e2e8f0'}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - number / total)}
          className="intro-step-ring"
        />
      </svg>
      <span>
        {number}/{total}
      </span>
    </span>
  )
}

function OptionCard({ option, selected, disabled, onSelect, index }) {
  const [Icon, tone] = OPTION_LOOK[option.id] || [Check, 'emerald']
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={
        'intro-option intro-rise app-login-press relative flex min-h-[132px] flex-col items-center justify-center gap-3 rounded-3xl border px-3 py-4 text-center ' +
        (selected ? 'is-selected' : '')
      }
      style={{ '--i': index }}
    >
      <span className={'intro-option-icon intro-tone-' + tone}>
        <Icon className="h-7 w-7" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <span className="text-[15px] font-semibold leading-snug text-slate-100">
        {option.label}
      </span>
      <span className="intro-option-check" aria-hidden="true">
        <Check className="h-3.5 w-3.5" strokeWidth={3.2} />
      </span>
    </button>
  )
}

/**
 * Presentación de la primera instalación en la APK: bienvenida, tres
 * preguntas, un plan con las respuestas, un recorrido por lo que hace la app y
 * la privacidad. Al terminar llama a `onFinish('signup' | 'signin')`.
 */
export default function IntroOnboarding({ onFinish }) {
  const [screen, setScreen] = useState('welcome')
  const [direction, setDirection] = useState('forward')
  const [answers, setAnswers] = useState({
    goal: null,
    categories: [],
    method: null,
  })
  const [planReady, setPlanReady] = useState(false)
  const [tourIndex, setTourIndex] = useState(0)
  const swipeRef = useRef(null)

  const go = (next, dir = 'forward') => {
    setDirection(dir)
    setScreen(next)
    if (next === 'building') setPlanReady(false)
  }
  const next = () => go(FLOW[FLOW.indexOf(screen) + 1])
  const back = () => {
    if (screen === 'tour' && tourIndex > 0) {
      setDirection('back')
      setTourIndex(tourIndex - 1)
      return
    }
    const target = screen === 'plan' ? 'method' : FLOW[FLOW.indexOf(screen) - 1]
    if (target) go(target, 'back')
  }
  const finish = (mode) => {
    saveIntroState(answers)
    haptic('success')
    onFinish?.(mode)
  }

  const select = (key, id) => {
    haptic('selection')
    setAnswers((current) =>
      key === 'categories'
        ? {
            ...current,
            categories: toggleIntroCategory(current.categories, id),
          }
        : { ...current, [key]: id },
    )
  }

  const tourNext = () => {
    if (tourIndex < TOUR.length - 1) {
      setDirection('forward')
      setTourIndex(tourIndex + 1)
    } else go('privacy')
  }

  const onTouchStart = (event) => {
    swipeRef.current = event.touches[0]?.clientX ?? null
  }
  const onTouchEnd = (event) => {
    const startX = swipeRef.current
    swipeRef.current = null
    const endX = event.changedTouches[0]?.clientX
    if (startX == null || endX == null) return
    const delta = endX - startX
    if (delta < -50) tourNext()
    else if (delta > 50 && tourIndex > 0) back()
  }

  const showBack = screen !== 'welcome'
  const showSkip = ['goal', 'categories', 'method', 'tour'].includes(screen)
  const question = QUESTIONS[screen]
  const plan = buildIntroPlan(answers)
  const tour = TOUR[tourIndex]

  let body
  if (screen === 'welcome') {
    body = (
      <>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <AnimatedLogo size={64} className="app-login-logo" />
          <h1 className="app-login-step mt-6 text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.035em] text-white [--step:0]">
            Bienvenido a
            <br />
            <span className="text-emerald-300">Finanzas</span>
          </h1>
          <p className="app-login-step mt-3 max-w-[18rem] text-balance text-[15px] leading-relaxed text-slate-400 [--step:1]">
            Saber cuánto puedes gastar de verdad, sin hojas de cálculo.
          </p>
          <div className="app-login-step mt-10 w-full [--step:2]">
            <CategoryCarousel />
          </div>
        </div>
        <div className="app-login-step space-y-4 [--step:3]">
          <PrimaryButton onClick={next}>Empezar</PrimaryButton>
          <p className="text-center text-[15px] text-slate-300">
            ¿Ya tienes cuenta?{' '}
            <button
              type="button"
              onClick={() => finish('signin')}
              className="-my-3 inline-flex min-h-11 items-center font-semibold text-emerald-300 underline decoration-emerald-300/40 underline-offset-4"
            >
              Entrar
            </button>
          </p>
        </div>
      </>
    )
  } else if (question) {
    const key = screen
    const value = answers[key]
    const multi = key === 'categories'
    const ready = multi ? value.length > 0 : Boolean(value)
    body = (
      <>
        <div className="flex-1">
          <span className="intro-badge">
            <question.Icon
              className="h-7 w-7"
              strokeWidth={2}
              aria-hidden="true"
            />
          </span>
          <Title parts={question.title} className="mt-6" />
          <p className="mt-2 text-[15px] text-slate-400">
            {question.hint}
            {multi && value.length > 0 && (
              <span className="ml-2 font-semibold tabular-nums text-emerald-300">
                · {value.length} de {MAX_INTRO_CATEGORIES}
              </span>
            )}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3 pb-4">
            {question.options.map((option, index) => {
              const selected = multi
                ? value.includes(option.id)
                : value === option.id
              return (
                <OptionCard
                  key={option.id}
                  option={option}
                  index={index}
                  selected={selected}
                  disabled={
                    multi && !selected && value.length >= MAX_INTRO_CATEGORIES
                  }
                  onSelect={() => select(key, option.id)}
                />
              )
            })}
          </div>
        </div>
        <div className="intro-footer-fade sticky bottom-0 z-10 -mx-6 -mb-[calc(var(--finance-safe-area-bottom)+1.5rem)] px-6 pb-[calc(var(--finance-safe-area-bottom)+1.5rem)] pt-6">
          <PrimaryButton disabled={!ready} onClick={next}>
            {key === 'method' ? 'Crear mi plan' : 'Siguiente'}
          </PrimaryButton>
        </div>
      </>
    )
  } else if (screen === 'building') {
    body = (
      <>
        <div className="text-center">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] text-white">
            Preparando
            <br />
            <span className="text-emerald-300">tu plan…</span>
          </h1>
        </div>
        <div className="flex flex-1 items-center justify-center py-6">
          <PlanBuildingRing
            onDone={() => {
              setPlanReady(true)
              haptic('success')
            }}
          />
        </div>
        <div
          className={'space-y-3 ' + (planReady ? 'intro-fade-up' : 'invisible')}
        >
          <PrimaryButton disabled={!planReady} onClick={next}>
            Ver mi plan
          </PrimaryButton>
        </div>
        <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">
          Tus respuestas se quedan en este móvil.
        </p>
      </>
    )
  } else if (screen === 'plan') {
    body = (
      <>
        <div className="flex-1">
          <Title parts={['Tu plan para ', 'empezar']} />
          <p className="mt-2 text-[15px] text-slate-400">
            Tres pasos, hechos con tus respuestas.
          </p>
          <ol className="mt-7 space-y-3">
            {plan.map((step, index) => {
              const Icon = PLAN_ICONS[step.icon] || Check
              return (
                <li
                  key={step.id}
                  className="intro-rise flex gap-4 rounded-3xl border border-white/[0.07] bg-[#12161c] p-4"
                  style={{ '--i': index * 2 }}
                >
                  <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                    <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#0b0e12] text-xs font-bold tabular-nums text-amber-300 ring-1 ring-amber-300/30">
                      {index + 1}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[16px] font-semibold leading-snug text-slate-100">
                      {step.title}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-slate-400">
                      {step.text}
                    </span>
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
        <div className="pt-6">
          <PrimaryButton onClick={next}>Ver cómo funciona</PrimaryButton>
        </div>
      </>
    )
  } else if (screen === 'tour') {
    body = (
      <div
        className="flex flex-1 flex-col"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div
          key={tourIndex}
          className={'flex flex-1 flex-col intro-screen-' + direction}
        >
          <div className="text-center">
            <Title parts={tour.title} />
            <p className="mx-auto mt-3 max-w-[20rem] text-[15px] leading-relaxed text-slate-400">
              {tour.text}
            </p>
          </div>
          <div className="flex min-h-[300px] flex-1 items-center justify-center py-6">
            <div className="flex h-[300px] w-full max-w-[22rem] items-center justify-center">
              <tour.Scene />
            </div>
          </div>
        </div>
        <div
          className="mx-auto mb-5 flex items-center gap-2 rounded-full bg-white/[0.04] p-1.5"
          role="group"
          aria-label={'Paso ' + (tourIndex + 1) + ' de ' + TOUR.length}
        >
          {TOUR.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={'Ir al paso ' + (index + 1)}
              aria-current={index === tourIndex ? 'step' : undefined}
              onClick={() => {
                setDirection(index > tourIndex ? 'forward' : 'back')
                setTourIndex(index)
              }}
              className="flex min-h-11 items-center justify-center px-1"
            >
              <span
                className={
                  'intro-pager-dot ' + (index === tourIndex ? 'is-active' : '')
                }
              >
                {index === tourIndex ? 'Paso ' + (index + 1) : ''}
              </span>
            </button>
          ))}
        </div>
        <PrimaryButton onClick={tourNext}>Continuar</PrimaryButton>
      </div>
    )
  } else {
    body = (
      <>
        <div className="flex-1">
          <span className="intro-badge">
            <ShieldCheck
              className="h-7 w-7"
              strokeWidth={2}
              aria-hidden="true"
            />
          </span>
          <Title parts={['Tu dinero, ', 'bajo tu control']} className="mt-6" />
          <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
            Finanzas no es un banco ni mueve tu dinero: te ayuda a ordenarlo.
          </p>
          <ul className="mt-7 space-y-2.5">
            {PRIVACY.map(([Icon, text], index) => (
              <li
                key={text}
                className="intro-rise flex items-center gap-3.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3.5"
                style={{ '--i': index }}
              >
                <Icon
                  className="h-5 w-5 shrink-0 text-emerald-300"
                  aria-hidden="true"
                />
                <span className="text-[15px] text-slate-200">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4 pt-6">
          <PrimaryButton onClick={() => finish('signup')}>
            Crear mi cuenta
          </PrimaryButton>
          <p className="text-center text-[15px] text-slate-300">
            ¿Ya tienes cuenta?{' '}
            <button
              type="button"
              onClick={() => finish('signin')}
              className="-my-3 inline-flex min-h-11 items-center font-semibold text-emerald-300 underline decoration-emerald-300/40 underline-offset-4"
            >
              Entrar
            </button>
          </p>
        </div>
      </>
    )
  }

  return (
    <main className="app-login intro relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#0b0e12] text-slate-100">
      <div className="app-login-glow" aria-hidden="true">
        <span className="app-login-glow-a" />
        <span className="app-login-glow-b" />
      </div>
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6">
        <header className="flex min-h-[72px] items-center justify-between">
          {showBack ? (
            <button
              type="button"
              onClick={back}
              aria-label="Volver"
              className="app-login-press flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-slate-100"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <span />
          )}
          {question ? (
            <StepRing number={question.number} />
          ) : showSkip ? (
            <button
              type="button"
              onClick={() => go('privacy')}
              className="min-h-11 px-2 text-sm font-medium text-slate-400"
            >
              Saltar
            </button>
          ) : null}
        </header>
        <div
          key={screen}
          className={
            'intro-body flex flex-1 flex-col pb-[calc(var(--finance-safe-area-bottom)+1.5rem)] intro-screen-' +
            direction
          }
        >
          {body}
        </div>
      </div>
    </main>
  )
}
