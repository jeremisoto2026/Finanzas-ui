import { lazy, Suspense } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  Wallet,
  BarChart3,
  Clock3,
} from 'lucide-react'
import DineroDisponible from '@/components/dashboard/DineroDisponible'
import ResumenObligaciones from '@/components/dashboard/ResumenObligaciones'

const GraficoGastos = lazy(() => import('@/components/dashboard/GraficoGastos'))
const GraficoIngresos = lazy(() => import('@/components/dashboard/GraficoIngresos'))

function SectionHeading({ icon: Icon, eyebrow, title, description, trailing }) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-emerald-400/85">{eyebrow}</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-white sm:text-xl">{title}</h2>
          {description && <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400 sm:text-sm">{description}</p>}
        </div>
      </div>
      {trailing && <div className="sm:ml-auto">{trailing}</div>}
    </div>
  )
}

function QuickAction({ icon: Icon, title, description, accent, onClick }) {
  const tones = {
    rose: 'border-rose-500/20 bg-rose-500/[0.06] text-rose-300 group-hover:border-rose-400/35 group-hover:bg-rose-500/[0.10]',
    emerald: 'border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300 group-hover:border-emerald-400/35 group-hover:bg-emerald-500/[0.10]',
    sky: 'border-sky-500/20 bg-sky-500/[0.06] text-sky-300 group-hover:border-sky-400/35 group-hover:bg-sky-500/[0.10]',
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-[4.5rem] min-w-0 items-center gap-3 rounded-xl border border-slate-800/90 bg-slate-950/35 px-3.5 py-3 text-left transition hover:-translate-y-0.5 hover:border-slate-600 hover:bg-slate-900/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 sm:px-4"
    >
      <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ' + tones[accent]}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-100">{title}</span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">{description}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-300" />
    </button>
  )
}

function ChartLoading() {
  return <div role="status" className="min-h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
}

export default function Dashboard({ onNavigate }) {
  const today = new Date()
  const dateLabel = today.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const openNewMovement = (page, eventName) => {
    onNavigate?.(page)
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event(eventName))
    }))
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-7 pb-8 md:space-y-9">
      <header className="relative isolate overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0f1a2a] shadow-xl shadow-black/15">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.12),transparent_54%)]" />
        <div className="p-4 sm:p-6 lg:p-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 max-w-2xl">
              <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Resumen financiero
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">Inicio</h1>
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-400">
                Tu dinero, tus pagos y tus movimientos en un solo vistazo.
              </p>
            </div>
            <div className="flex w-fit items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950/45 px-3.5 py-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
                <CalendarDays className="h-[17px] w-[17px]" />
              </span>
              <span>
                <span className="block text-[9px] font-bold uppercase tracking-[0.15em] text-slate-500">Hoy</span>
                <span className="mt-0.5 block text-xs font-semibold capitalize text-slate-100">{dateLabel}</span>
              </span>
            </div>
          </div>

          <div className="mt-5 grid gap-2 border-t border-slate-800/80 pt-4 sm:grid-cols-3">
            <QuickAction
              icon={ArrowDownLeft}
              title="Nuevo gasto"
              description="Registrar una salida de dinero"
              accent="rose"
              onClick={() => openNewMovement('Gastos', 'finanzas:open-new-expense')}
            />
            <QuickAction
              icon={ArrowUpRight}
              title="Nuevo ingreso"
              description="Registrar una entrada de dinero"
              accent="emerald"
              onClick={() => openNewMovement('Ingresos', 'finanzas:open-new-income')}
            />
            <QuickAction
              icon={Clock3}
              title="Ver calendario"
              description="Consultar pagos y próximos vencimientos"
              accent="sky"
              onClick={() => onNavigate?.('Calendario')}
            />
          </div>
        </div>
      </header>

      <section aria-label="Dinero disponible" className="space-y-4">
        <SectionHeading
          icon={CircleDollarSign}
          eyebrow="01 · TU DINERO"
          title="Saldo de tus cuentas y dinero disponible"
          description="Consulta tus saldos, reservas y cuánto dinero queda libre."
        />
        <DineroDisponible />
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/35 px-3 py-3">
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p className="text-[11px] leading-5 text-slate-400"><strong className="font-semibold text-slate-200">Saldo de tus cuentas</strong><br />Dinero real registrado en tus cuentas.</p>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/35 px-3 py-3">
            <CircleDollarSign className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p className="text-[11px] leading-5 text-slate-400"><strong className="font-semibold text-slate-200">Dinero reservado</strong><br />Dinero apartado para tus objetivos.</p>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/35 px-3 py-3">
            <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
            <p className="text-[11px] leading-5 text-slate-400"><strong className="font-semibold text-slate-200">Presupuesto</strong><br />Un límite para controlar tus gastos.</p>
          </div>
        </div>
      </section>

      <section aria-label="Próximos compromisos" className="space-y-4">
        <SectionHeading
          icon={CalendarDays}
          eyebrow="02 · LO QUE VIENE"
          title="Pagos y compromisos"
          description="Ten a la vista las cuotas, pagos fijos y cantidades pendientes."
          trailing={
            <button
              type="button"
              onClick={() => onNavigate?.('Calendario')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/35 hover:text-emerald-300"
            >
              Abrir calendario <ChevronRight className="h-3.5 w-3.5" />
            </button>
          }
        />
        <ResumenObligaciones />
      </section>

      <section aria-label="Evolución financiera" className="space-y-4">
        <SectionHeading
          icon={BarChart3}
          eyebrow="03 · TU EVOLUCIÓN"
          title="Ingresos y gastos"
          description="Compara tus entradas y salidas según los movimientos contabilizados."
          trailing={
            <span className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/60 px-3 py-2 text-[10px] font-medium text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Datos registrados
            </span>
          }
        />
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 2xl:grid-cols-2">
          <div className="min-w-0">
            <Suspense fallback={<ChartLoading />}>
              <GraficoIngresos />
            </Suspense>
          </div>
          <div className="min-w-0">
            <Suspense fallback={<ChartLoading />}>
              <GraficoGastos />
            </Suspense>
          </div>
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-900/35 px-3.5 py-3 text-[11px] leading-5 text-slate-500">
        <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>El resumen reúne información de tus cuentas y movimientos. Los presupuestos orientan tus gastos y las reservas representan dinero apartado; no son cargos bancarios.</p>
      </div>
    </div>
  )
}
