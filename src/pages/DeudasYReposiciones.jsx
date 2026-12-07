import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowLeftRight, Scale } from 'lucide-react'

const Deudas = lazy(() => import('@/pages/Deudas'))
const Reposiciones = lazy(() => import('@/pages/Compromisos'))

export default function DeudasYReposiciones() {
  const [activeTab, setActiveTab] = useState('deudas')

  useEffect(() => {
    const showDebts = () => setActiveTab('deudas')
    const showReplenishments = () => setActiveTab('reposiciones')
    window.addEventListener('finanzas:show-debts', showDebts)
    window.addEventListener('finanzas:show-replenishments', showReplenishments)
    return () => {
      window.removeEventListener('finanzas:show-debts', showDebts)
      window.removeEventListener(
        'finanzas:show-replenishments',
        showReplenishments,
      )
    }
  }, [])

  const tabs = [
    { id: 'deudas', label: 'Préstamos y deudas', icon: Scale },
    { id: 'reposiciones', label: 'Por reponer', icon: ArrowLeftRight },
  ]

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-8">
      <div
        role="tablist"
        aria-label="Deudas y dinero por reponer"
        className="grid grid-cols-2 rounded-xl bg-slate-900 p-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              id={'tab-' + tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls="panel-deudas-reposiciones"
              onClick={() => setActiveTab(tab.id)}
              className={
                'inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] px-2 text-[13px] font-semibold transition-colors ' +
                (activeTab === tab.id
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200')
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          )
        })}
      </div>

      <section
        id="panel-deudas-reposiciones"
        role="tabpanel"
        aria-labelledby={'tab-' + activeTab}
        className="min-w-0"
      >
        <Suspense
          fallback={
            <div
              role="status"
              className="rounded-2xl border border-white/[0.06] bg-slate-900 p-6 text-sm text-slate-400"
            >
              Cargando información…
            </div>
          }
        >
          {activeTab === 'deudas' ? <Deudas /> : <Reposiciones />}
        </Suspense>
      </section>
    </div>
  )
}
