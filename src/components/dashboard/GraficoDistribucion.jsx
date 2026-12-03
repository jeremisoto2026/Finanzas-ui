import { apiFetch } from '@/lib/api'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { AlertCircle, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'

const euro = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
})

const monthKey = (value) => String(value || '').slice(0, 7)

const monthLabel = (value) => {
  const [year, month] = String(value || '').split('-').map(Number)
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return value || ''
  const label = new Date(year, month - 1, 1).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  })
  return label.charAt(0).toLocaleUpperCase('es-ES') + label.slice(1)
}

// Un color determinista por categoría: la misma categoría conserva su color
// tanto en ingresos como en gastos y al cambiar de mes.
const colorForCategory = (name) => {
  const normalized = String(name || 'Otros').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const hash = [...normalized].reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 7)
  const hue = hash % 360
  return `hsl(${hue} 68% 58%)`
}

function ChartTooltip({ active, payload, kind }) {
  if (!active || !payload?.length) return null
  const item = payload[0].payload
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 shadow-xl">
      <p className="text-sm font-semibold text-white">{item.name}</p>
      <p className={`mt-1 text-sm ${kind === 'income' ? 'text-emerald-300' : 'text-rose-300'}`}>
        {euro.format(item.value)}
      </p>
      <p className="text-xs text-slate-400">{item.percentage.toFixed(1)}% del periodo</p>
    </div>
  )
}

export default function GraficoDistribucion({ kind, month, modo = 'mesActual' }) {
  const isIncome = kind === 'income'
  const title = isIncome ? 'Ingresos' : 'Gastos'
  const endpoint = isIncome ? '/api/ingresos' : '/api/gastos'
  const AccentIcon = isIncome ? TrendingUp : TrendingDown
  const accentText = isIncome ? 'text-emerald-300' : 'text-rose-300'
  const accentBg = isIncome ? 'bg-emerald-500/10' : 'bg-rose-500/10'
  const accentBorder = isIncome ? 'border-emerald-500/20' : 'border-rose-500/20'
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await apiFetch(endpoint, { cache: 'no-store' })
      if (!response.ok) throw new Error(`No se pudieron cargar los ${title.toLowerCase()}.`)
      const result = await response.json()
      if (!Array.isArray(result)) throw new Error('La respuesta recibida no tiene un formato válido.')
      setMovements(result)
    } catch (err) {
      setError(err?.message || `Error al cargar los ${title.toLowerCase()}.`)
    } finally {
      setLoading(false)
    }
  }, [endpoint, title])

  useEffect(() => {
    void loadData()
    const refresh = () => { void loadData() }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('finanzas:transactions-updated', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('finanzas:transactions-updated', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [loadData])

  const selectedMonth = month || (modo === 'mesActual'
    ? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    : '')

  const chart = useMemo(() => {
    const grouped = new Map()
    movements.forEach((movement) => {
      if (!movement.fecha) return
      if (selectedMonth && monthKey(movement.fecha) !== selectedMonth) return
      const amount = Number(movement.monto)
      if (!Number.isFinite(amount) || amount <= 0) return
      const category = String(movement.categoria || (isIncome ? 'Otros ingresos' : 'Otros gastos')).trim()
      grouped.set(category, (grouped.get(category) || 0) + Math.round(amount * 100))
    })

    const data = [...grouped.entries()]
      .map(([name, rawValue]) => ({
        name,
        value: rawValue / 100,
        color: colorForCategory(name),
      }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es'))

    const totalCents = data.reduce((sum, item) => sum + Math.round(item.value * 100), 0)
    const total = totalCents / 100
    return {
      total,
      data: data.map((item) => ({
        ...item,
        percentage: total > 0 ? (item.value / total) * 100 : 0,
      })),
    }
  }, [movements, selectedMonth, isIncome])

  const periodLabel = selectedMonth ? monthLabel(selectedMonth) : 'Todos los periodos'

  return (
    <Card className="h-full min-w-0 border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-black/10 sm:p-6">
      <CardHeader className="!flex !flex-col !items-stretch !justify-start space-y-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className={`shrink-0 rounded-xl p-2.5 ${accentBg}`}>
            <AccentIcon className={`h-5 w-5 ${accentText}`} />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base font-semibold text-white">{title}</CardTitle>
            <p className="mt-0.5 break-words text-xs leading-5 text-slate-400">Distribución por categoría · {periodLabel}</p>
          </div>
        </div>
        <div className="flex">
          <span className={`inline-flex max-w-full rounded-full border px-2.5 py-1 text-[10px] font-semibold ${accentBorder} ${accentText}`}>
            {chart.data.length} {chart.data.length === 1 ? 'categoría' : 'categorías'}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-800 pt-3">
          <span className="text-xs text-slate-400">Total del periodo</span>
          <span className={`ml-auto whitespace-nowrap text-xl font-semibold tracking-tight tabular-nums sm:text-2xl ${accentText}`}>{euro.format(chart.total)}</span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div role="status" className="flex min-h-64 items-center justify-center gap-3 text-slate-400">
            <RefreshCw className="h-5 w-5 animate-spin text-emerald-400" />
            Cargando distribución de {title.toLowerCase()}…
          </div>
        ) : error ? (
          <div role="alert" className="flex min-h-48 flex-col items-center justify-center text-center">
            <AlertCircle className="mb-3 h-9 w-9 text-rose-400" />
            <p className="text-sm font-semibold text-rose-200">No se pudo cargar el gráfico de {title.toLowerCase()}</p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">{error}</p>
            <button type="button" onClick={() => void loadData()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300">
              <RefreshCw className="h-3.5 w-3.5" /> Reintentar
            </button>
          </div>
        ) : chart.data.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center text-center">
            <AccentIcon className="mb-3 h-10 w-10 text-slate-600" />
            <p className="text-sm font-medium text-slate-300">Todavía no hay {isIncome ? 'ingresos' : 'gastos'} en este periodo</p>
            <p className="mt-1 text-xs text-slate-500">Cuando registres un movimiento contabilizado aparecerá aquí.</p>
          </div>
        ) : (
          <>
            <div className="relative h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chart.data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={91} paddingAngle={2} stroke="#0f172a" strokeWidth={2}>
                    {chart.data.map((item) => <Cell key={item.name} fill={item.color} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip kind={kind} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] uppercase tracking-wider text-slate-500">Total</span>
                <span className="mt-1 max-w-[46%] truncate text-sm font-bold tabular-nums text-white">{euro.format(chart.total)}</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-300">Detalle por categoría</h3>
                <span className="text-[10px] text-slate-500">Todas las categorías</span>
              </div>
              {chart.data.map((item) => (
                <div key={item.name} className="flex items-center gap-3 text-sm">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="min-w-0 flex-1 truncate text-slate-300">{item.name}</span>
                  <span className="w-14 text-right text-xs tabular-nums text-slate-500">{item.percentage.toFixed(1)}%</span>
                  <span className="w-24 text-right text-xs font-semibold tabular-nums text-white">{euro.format(item.value)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
