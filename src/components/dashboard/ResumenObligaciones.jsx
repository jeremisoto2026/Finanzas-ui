import { apiFetch } from '@/lib/api'
import { useEffect, useMemo, useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import { buildCalendarEvents } from '@/lib/calendar-events'

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const MAX_ROWS = 4

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function shortMonth(value) {
  const date = new Date(value + 'T00:00:00')
  return date
    .toLocaleDateString('es-ES', { month: 'short' })
    .replace('.', '')
    .toUpperCase()
}

// Próximos pagos fijos y cuotas pendientes. Incluye los vencidos de las últimas
// semanas para que no se queden olvidados.
export default function ResumenObligaciones() {
  const [data, setData] = useState({
    installments: [],
    fixed: [],
    loading: true,
    error: '',
  })

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const responses = await Promise.all([
          apiFetch('/api/compras-cuotas', { cache: 'no-store' }),
          apiFetch('/api/pagos-fijos', { cache: 'no-store' }),
        ])
        if (responses.some((response) => !response.ok))
          throw new Error('No se pudieron cargar los próximos pagos.')
        const [installments, fixed] = await Promise.all(
          responses.map((response) => response.json()),
        )
        if (!active) return
        setData({
          installments: Array.isArray(installments) ? installments : [],
          fixed: Array.isArray(fixed) ? fixed : [],
          loading: false,
          error: '',
        })
      } catch (error) {
        if (!active) return
        setData((current) => ({
          ...current,
          loading: false,
          error: error.message || 'Error al cargar los próximos pagos.',
        }))
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  const upcoming = useMemo(() => {
    const today = startOfToday()
    const from = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 45,
    )
    const to = new Date(
      today.getFullYear(),
      today.getMonth() + 2,
      today.getDate(),
    )
    const totals = new Map(
      data.installments.map((plan) => [
        plan.id,
        Number(plan.cuotasTotales || plan.cuotas || 0),
      ]),
    )
    const todayKey = dateKey(today)
    return buildCalendarEvents(data.fixed, data.installments, [], from, to)
      .filter(
        (event) =>
          event.status === 'planned' &&
          (event.type === 'fixed' || event.type === 'installment'),
      )
      .map((event) => {
        const isInstallment = event.type === 'installment'
        const total = isInstallment ? totals.get(event.planId) : 0
        return {
          ...event,
          name: isInstallment
            ? event.title.replace(/ · cuota \d+$/, '')
            : event.title,
          subtitle: isInstallment
            ? 'Cuota ' + event.installmentNumber + (total ? ' de ' + total : '')
            : 'Pago fijo',
          overdue: event.date < todayKey,
        }
      })
      .slice(0, MAX_ROWS)
  }, [data])

  if (data.loading) {
    return (
      <div
        className="space-y-2"
        role="status"
        aria-label="Cargando próximos pagos"
      >
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-12 animate-pulse rounded-xl bg-slate-900"
          />
        ))}
      </div>
    )
  }

  if (data.error) {
    return (
      <p
        role="alert"
        className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-200"
      >
        {data.error}
      </p>
    )
  }

  if (upcoming.length === 0) {
    return (
      <p className="flex items-center gap-2.5 py-3 text-sm text-slate-400">
        <CalendarCheck className="h-4 w-4 shrink-0 text-emerald-400" />
        No tienes pagos fijos ni cuotas pendientes en las próximas semanas.
      </p>
    )
  }

  return (
    <ul aria-label="Próximos pagos fijos y cuotas">
      {upcoming.map((item, index) => (
        <li
          key={item.id}
          className={
            'flex min-w-0 items-center gap-3 py-3.5 ' +
            (index > 0 ? 'border-t border-white/[0.06]' : '')
          }
        >
          <span className="w-9 shrink-0 text-center">
            <span
              className={
                'block text-[10px] font-semibold ' +
                (item.overdue ? 'text-amber-300' : 'text-slate-500')
              }
            >
              {shortMonth(item.date)}
            </span>
            <span
              className={
                'block text-base font-bold leading-tight tabular-nums ' +
                (item.overdue ? 'text-amber-300' : 'text-slate-100')
              }
            >
              {Number(item.date.slice(8, 10))}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-slate-100">
              {item.name}
            </span>
            <span
              className={
                'block truncate text-xs ' +
                (item.overdue ? 'text-amber-300' : 'text-slate-500')
              }
            >
              {item.overdue ? 'Vencido · ' + item.subtitle : item.subtitle}
            </span>
          </span>
          <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-slate-100">
            {euro(item.amount)}
          </span>
        </li>
      ))}
    </ul>
  )
}
