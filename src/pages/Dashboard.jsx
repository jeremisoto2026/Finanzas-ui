import { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Plus,
} from 'lucide-react'
import { useDisplayName } from '@/hooks/useDisplayName'
import DineroDisponible from '@/components/dashboard/DineroDisponible'
import ResumenMensual from '@/components/dashboard/ResumenMensual'
import { getMadridMonth } from '@/lib/dashboard-monthly-summary'
import ResumenObligaciones from '@/components/dashboard/ResumenObligaciones'
import GastoPorCategoria from '@/components/dashboard/GastoPorCategoria'
import AvisosGastos from '@/components/dashboard/AvisosGastos'

const quickActions = [
  { key: 'expense', label: 'Gasto', icon: ArrowUpRight },
  { key: 'income', label: 'Ingreso', icon: ArrowDownLeft },
  { key: 'transfer', label: 'Traspaso', icon: ArrowLeftRight },
]

export default function Dashboard({ onNavigate, onAdd, pendingCount = 0 }) {
  const displayName = useDisplayName()
  const [selectedMonth, setSelectedMonth] = useState(getMadridMonth)
  const dateLabel = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="mx-auto w-full max-w-xl space-y-7 pb-8 lg:max-w-6xl">
      <header
        className="flex items-center gap-3"
        style={{ paddingTop: 'var(--finance-safe-area-top)' }}
      >
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-slate-200"
        >
          {(displayName || 'F').charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-slate-400 first-letter:uppercase">
            {dateLabel}
          </p>
          <h1 className="truncate text-base font-semibold text-slate-100">
            {displayName ? 'Hola, ' + displayName : 'Hola'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate?.('Recordatorios')}
          aria-label="Avisos y recordatorios"
          title="Avisos y recordatorios"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition-colors hover:bg-slate-800"
        >
          <Bell className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          onClick={() => onAdd?.('expense')}
          aria-label="Registrar gasto"
          title="Registrar gasto"
          className="flex h-11 w-11 lg:hidden shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-emerald-950 transition-colors hover:bg-emerald-300"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
        </button>
      </header>

      {/* Móvil: una columna. Escritorio: saldo y mes a la izquierda; pagos y categorías a la derecha. */}
      <div className="space-y-7 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="min-w-0 space-y-7">
          <DineroDisponible onNavigate={onNavigate}>
            <div className="!mt-4 flex gap-2">
              {quickActions.map((action) => {
                const Icon = action.icon
                return (
                  <button
                    key={action.key}
                    type="button"
                    onClick={() =>
                      action.key === 'transfer'
                        ? onNavigate?.('Transferencias')
                        : onAdd?.(action.key)
                    }
                    className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-[13px] font-semibold text-slate-100 transition-colors hover:bg-slate-700"
                  >
                    <Icon className="h-4 w-4" strokeWidth={2} />
                    {action.label}
                  </button>
                )
              })}
            </div>

            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate?.('Movimientos pendientes')}
                className="!mt-4 flex w-full items-center gap-3 rounded-[14px] border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-3 text-left transition-colors hover:bg-amber-400/[0.1]"
              >
                <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 px-1.5 text-xs font-bold tabular-nums text-amber-950">
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-100">
                    {pendingCount === 1
                      ? 'Movimiento por revisar'
                      : 'Movimientos por revisar'}
                  </span>
                  <span className="block text-xs text-slate-400">
                    Detectados en tus avisos del banco
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-amber-300" />
              </button>
            )}
          </DineroDisponible>

          <AvisosGastos onNavigate={onNavigate} />

          <ResumenMensual
            month={selectedMonth}
            onMonthChange={setSelectedMonth}
            onNavigate={onNavigate}
          />
        </div>

        <div className="min-w-0 space-y-7">
          <section aria-labelledby="inicio-proximos">
            <div className="mb-0.5 flex items-center justify-between gap-3">
              <h2
                id="inicio-proximos"
                className="text-[15px] font-semibold text-slate-100"
              >
                Próximos pagos
              </h2>
              <button
                type="button"
                onClick={() => onNavigate?.('Calendario')}
                className="inline-flex min-h-11 items-center text-[13px] font-medium text-emerald-400 hover:text-emerald-300"
              >
                Calendario
              </button>
            </div>
            <ResumenObligaciones />
          </section>

          <GastoPorCategoria month={selectedMonth} onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  )
}
