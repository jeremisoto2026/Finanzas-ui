import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Copy,
  Inbox,
  PiggyBank,
  Settings2,
  TrendingUp,
  X,
} from 'lucide-react'
import { apiFetch, getGastos } from '@/lib/api'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import { toCents } from '@/lib/finance-core'
import { buildCalendarEvents } from '@/lib/calendar-events'
import { detectSpendingAnomalies } from '@/lib/spending-anomalies'
import {
  DUE_SOON_DAYS,
  buildNotificationItems,
  notificationBadgeCount,
} from '@/lib/notification-center'
import { useDialogFocus } from '@/lib/useDialogFocus'
import { useDismissedIds } from '@/hooks/useDismissedIds'

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const shortDate = (value) =>
  new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))

function todayInMadrid() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

async function readList(path) {
  const response = await apiFetch(path, { cache: 'no-store' })
  if (!response.ok) throw new Error('No se pudieron cargar los avisos.')
  const data = await response.json()
  return Array.isArray(data) ? data : []
}

const listQuery = (path) => ({
  queryKey: ['notification-center', path],
  queryFn: () => readList(path),
  staleTime: 60_000,
})

const TONES = {
  danger: 'bg-rose-500/15 text-rose-300',
  warning: 'bg-amber-400/10 text-amber-300',
  info: 'bg-sky-400/10 text-sky-300',
}

/** Texto, icono y destino de cada aviso. */
function describe(item) {
  if (item.kind === 'pending') {
    return {
      Icon: Inbox,
      title:
        item.count === 1
          ? '1 movimiento por revisar'
          : `${item.count} movimientos por revisar`,
      detail: 'Detectados en tus avisos del banco',
      target: 'Movimientos pendientes',
    }
  }
  if (item.kind === 'payment') {
    const { payment } = item
    const when = payment.overdue
      ? `Venció el ${shortDate(payment.date)}`
      : payment.dueToday
        ? 'Vence hoy'
        : `Vence el ${shortDate(payment.date)}`
    return {
      Icon: CalendarClock,
      title: payment.title,
      detail: `${when} · ${euro(payment.amount)}`,
      target: 'Calendario',
    }
  }
  if (item.kind === 'budget') {
    const { budget } = item
    return {
      Icon: PiggyBank,
      title:
        budget.percent >= 100
          ? `Presupuesto de ${budget.category} superado`
          : `${budget.category} al ${budget.percent} %`,
      detail: `${euro(budget.spentCents / 100)} gastados de ${euro(budget.plannedCents / 100)}`,
      target: 'Gestión financiera',
    }
  }
  const { anomaly } = item
  return {
    Icon: anomaly.type === 'duplicate' ? Copy : TrendingUp,
    title:
      anomaly.type === 'duplicate'
        ? 'Posible cargo duplicado'
        : 'Gasto fuera de lo habitual',
    detail: `${anomaly.concepto} · ${euro(anomaly.monto)}`,
    target: 'Gastos',
  }
}

/**
 * Campana de Inicio: reúne lo que pide atención (movimientos del banco por
 * revisar, pagos vencidos o cercanos, presupuestos al límite y gastos raros)
 * y lleva a la pantalla donde se resuelve cada cosa.
 */
export default function CentroAvisos({ pendingCount = 0, onNavigate }) {
  const [open, setOpen] = useState(false)
  const pendingTarget = useRef(null)
  const [dismissed] = useDismissedIds('finanzas:avisos-gastos')
  const [dismissedBudgets, dismissBudget] = useDismissedIds(
    'finanzas:avisos-presupuestos',
  )

  const fixedQuery = useQuery(listQuery('/api/pagos-fijos'))
  const installmentsQuery = useQuery(listQuery('/api/compras-cuotas'))
  const budgetsQuery = useQuery(listQuery('/api/presupuestos'))
  const expensesQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const expenses = Array.isArray(expensesQuery.data)
    ? expensesQuery.data
    : EMPTY_MOVEMENTS
  const loadFailed =
    fixedQuery.isError || installmentsQuery.isError || budgetsQuery.isError
  const loading =
    fixedQuery.isPending ||
    installmentsQuery.isPending ||
    budgetsQuery.isPending

  const items = useMemo(() => {
    const today = todayInMadrid()
    const [year, month, day] = today.split('-').map(Number)
    const paymentEvents = buildCalendarEvents(
      fixedQuery.data || [],
      installmentsQuery.data || [],
      [],
      new Date(year, month - 1, day - 45),
      new Date(year, month - 1, day + DUE_SOON_DAYS),
    )
    return buildNotificationItems({
      today,
      pendingCount,
      paymentEvents,
      budgets: budgetsQuery.data || [],
      expenses,
      anomalies: detectSpendingAnomalies(expenses, { today, dismissed }),
      dismissedBudgets,
    })
  }, [
    budgetsQuery.data,
    dismissed,
    dismissedBudgets,
    expenses,
    fixedQuery.data,
    installmentsQuery.data,
    pendingCount,
  ])
  const badge = notificationBadgeCount(items)

  // El panel se pinta en <body> para quedar por encima de las tarjetas
  // animadas de Inicio. Ocupa una entrada del historial para que el botón «atrás» de
  // Android lo cierre en vez de salir de la app.
  const close = useCallback(() => {
    if (window.history.state?.finanzasAvisos) window.history.back()
    else setOpen(false)
  }, [])
  const panelRef = useDialogFocus(open, close)

  useEffect(() => {
    if (!open) return undefined
    const onBack = () => {
      setOpen(false)
      const target = pendingTarget.current
      pendingTarget.current = null
      if (target) onNavigate?.(target)
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [onNavigate, open])

  const openPanel = () => {
    window.history.pushState(
      { ...(window.history.state || {}), finanzasAvisos: true },
      '',
    )
    setOpen(true)
    void fixedQuery.refetch()
    void installmentsQuery.refetch()
    void budgetsQuery.refetch()
  }

  const go = (item, target) => {
    if (item?.kind === 'anomaly') {
      window.__finanzasPendingExpenseFocus = {
        merchant: item.anomaly.concepto,
        amountCents: toCents(item.anomaly.monto),
      }
    }
    if (window.history.state?.finanzasAvisos) {
      pendingTarget.current = target
      window.history.back()
    } else {
      setOpen(false)
      onNavigate?.(target)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openPanel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          badge
            ? `Avisos: ${badge} ${badge === 1 ? 'cosa' : 'cosas'} por revisar`
            : 'Avisos'
        }
        title="Avisos"
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition-colors hover:bg-slate-800"
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.8} />
        {badge > 0 && (
          <span
            aria-hidden="true"
            className="finance-pop-in absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold tabular-nums text-white ring-2 ring-slate-950"
          >
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) close()
            }}
          >
            <section
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="centro-avisos-title"
              tabIndex={-1}
              className="finance-pop-in absolute left-3 right-3 flex origin-top-right flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl shadow-black/60 outline-none sm:left-auto sm:w-[26rem]"
              style={{
                top: 'calc(var(--finance-safe-area-top) + 4rem)',
                maxHeight:
                  'calc(100dvh - var(--finance-safe-area-top) - var(--finance-safe-area-bottom) - 6rem)',
              }}
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
                <h2
                  id="centro-avisos-title"
                  className="text-base font-semibold text-slate-100"
                >
                  Avisos
                </h2>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Cerrar avisos"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {items.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-10 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300">
                      <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-slate-100">
                      {loading ? 'Comprobando…' : 'Todo en orden'}
                    </p>
                    {!loading && (
                      <p className="mt-1 text-xs leading-5 text-slate-400">
                        No hay pagos vencidos, presupuestos al límite ni
                        movimientos por revisar.
                      </p>
                    )}
                  </div>
                ) : (
                  <ul>
                    {items.map((item, index) => {
                      const { Icon, title, detail, target } = describe(item)
                      return (
                        <li
                          key={item.id}
                          className={`flex items-center ${
                            index ? 'border-t border-white/[0.06]' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => go(item, target)}
                            className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.03]"
                          >
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONES[item.tone]}`}
                            >
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-100">
                                {title}
                              </span>
                              <span className="block truncate text-xs text-slate-400">
                                {detail}
                              </span>
                            </span>
                            {!item.dismissKey && (
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-slate-500"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                          {item.dismissKey && (
                            <button
                              type="button"
                              onClick={() => dismissBudget(item.dismissKey)}
                              aria-label={`Entendido: ocultar «${title}» hasta fin de mes`}
                              className="mr-3 inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-xs font-semibold text-emerald-400 transition-colors hover:bg-white/[0.04] hover:text-emerald-300"
                            >
                              Entendido
                            </button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {loadFailed && (
                  <p
                    role="alert"
                    className="border-t border-white/[0.06] px-4 py-3 text-xs text-rose-300"
                  >
                    No se pudieron cargar los pagos o los presupuestos.
                    Inténtalo más tarde.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => go(null, 'Recordatorios')}
                className="flex min-h-12 items-center justify-center gap-2 border-t border-white/[0.06] px-4 text-sm font-medium text-emerald-400 transition-colors hover:bg-white/[0.03] hover:text-emerald-300"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                Configurar recordatorios
              </button>
            </section>
          </div>,
          document.body,
        )}
    </>
  )
}
