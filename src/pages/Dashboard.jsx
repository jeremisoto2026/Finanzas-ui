import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronRight, Inbox, Wallet } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import DineroDisponible from '@/components/dashboard/DineroDisponible'
import ResumenMensual from '@/components/dashboard/ResumenMensual'
import { getMadridMonth } from '@/lib/dashboard-monthly-summary'
import ResumenObligaciones from '@/components/dashboard/ResumenObligaciones'

const GraficoGastos = lazy(() => import('@/components/dashboard/GraficoGastos'))
const GraficoIngresos = lazy(() => import('@/components/dashboard/GraficoIngresos'))

function SectionHeading({ title, description, trailing }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">{title}</h2>
        {description && <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-400 sm:text-sm">{description}</p>}
      </div>
      {trailing && <div className="sm:ml-auto">{trailing}</div>}
    </div>
  )
}

function useDisplayName() {
  const [name, setName] = useState('')
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { data: auth } = await supabase.auth.getUser()
        const user = auth?.user
        if (!user) return
        const { data } = await supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle()
        const raw = String(data?.display_name || user.user_metadata?.full_name || user.user_metadata?.name || '').trim()
        if (active && raw) setName(raw.split(/s+/)[0])
      } catch {
        // El saludo es decorativo: sin nombre se muestra «Hola».
      }
    })()
    return () => { active = false }
  }, [])
  return name
}

const quickActions = [
  { key: 'expense', label: 'Gasto', icon: ArrowUpRight },
  { key: 'income', label: 'Ingreso', icon: ArrowDownLeft },
  { key: 'transfer', label: 'Traspaso', icon: ArrowLeftRight },
]

function ChartLoading() {
  return <div role="status" className="min-h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
}

export default function Dashboard({ onNavigate, onAdd, pendingCount = 0 }) {
  const displayName = useDisplayName()
  const [selectedMonth, setSelectedMonth] = useState(getMadridMonth)
  const today = new Date()
  const dateLabel = today.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-8 pb-8 md:space-y-10">
      <header className="space-y-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-slate-200">{(displayName || 'F').charAt(0).toUpperCase()}</span>
          <div className="min-w-0">
            <p className="text-xs capitalize text-slate-400">{dateLabel}</p>
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">{displayName ? 'Hola, ' + displayName : 'Hola'}</h1>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:max-w-md">
          {quickActions.map((action) => {
            const Icon = action.icon
            return (
              <button
                key={action.key}
                type="button"
                onClick={() => action.key === 'transfer' ? onNavigate?.('Transferencias') : onAdd?.(action.key)}
                className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/[0.06] bg-slate-900 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-slate-100"><Icon className="h-4 w-4" strokeWidth={2} /></span>
                {action.label}
              </button>
            )
          })}
        </div>

        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate?.('Movimientos pendientes')}
            className="flex w-full items-center gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] p-3.5 text-left transition-colors hover:bg-amber-400/[0.11] sm:max-w-md"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300"><Inbox className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-amber-100"><span className="tabular-nums">{pendingCount}</span> {pendingCount === 1 ? 'movimiento por revisar' : 'movimientos por revisar'}</span>
              <span className="block text-xs text-amber-200/70">Detectados en los avisos de tu banco</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-amber-300" />
          </button>
        )}
      </header>

      <section aria-label="Dinero disponible" className="space-y-4">
        <SectionHeading title="Tu dinero disponible" description="La cantidad que puedes utilizar ahora, después de descontar tus reservas activas." />
        <DineroDisponible selectedMonth={selectedMonth} />
        <ResumenMensual month={selectedMonth} onMonthChange={setSelectedMonth} />
      </section>

      <section aria-label="Próximos compromisos" className="space-y-4">
        <SectionHeading title="Próximos pagos" description="Ten a la vista las cuotas, pagos fijos y cantidades pendientes." trailing={<button type="button" onClick={() => onNavigate?.('Calendario')} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-emerald-400 transition hover:text-emerald-300">Ver calendario <ChevronRight className="h-3.5 w-3.5" /></button>} />
        <ResumenObligaciones />
      </section>

      <section aria-label="Evolución financiera" className="space-y-4">
        <SectionHeading title="Ingresos y gastos" description="Compara tus entradas y salidas contabilizadas del mismo mes. Cambia el periodo desde el resumen mensual."  />
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 2xl:grid-cols-2">
          <div className="min-w-0"><Suspense fallback={<ChartLoading />}><GraficoIngresos month={selectedMonth} /></Suspense></div>
          <div className="min-w-0"><Suspense fallback={<ChartLoading />}><GraficoGastos month={selectedMonth} /></Suspense></div>
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-900/35 px-3.5 py-3 text-[11px] leading-5 text-slate-400">
        <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>El resumen reúne información de tus cuentas y movimientos. Los presupuestos orientan tus gastos y las reservas representan dinero apartado; no son cargos bancarios.</p>
      </div>
    </div>
  )
}
