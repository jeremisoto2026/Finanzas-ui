import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { closeTopLayer, createPageHistory } from '@/lib/back-navigation'
import FeedbackToaster from '@/components/ui/FeedbackToaster'
import CelebrationLayer from '@/components/ui/CelebrationLayer'
import PullToRefresh from '@/components/ui/PullToRefresh'
import { haptic, subscribeFeedback } from '@/lib/feedback'
import { refreshBalanceWidget } from '@/lib/native-widget'
import {
  Home,
  Receipt,
  TrendingUp,
  Landmark,
  MoreHorizontal,
  X,
  ChevronRight,
  ArrowLeftRight,
  Wallet,
  CalendarDays,
  CircleDollarSign,
  BellRing,
  BrainCircuit,
  Inbox,
  PieChart,
  LogOut,
  FileUp,
  LineChart,
  Sparkles,
} from 'lucide-react'
import Sidebar from './Sidebar'
import Navbar from './Navbar'
import { useSettingsAttention } from '@/hooks/useSettingsAttention'
import { useDisplayName } from '@/hooks/useDisplayName'
import { requestCreate } from '@/lib/pending-create'
import {
  consumePendingNotificationNavigation,
  isFinanzasAndroid,
} from '@/lib/native-captures'

const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Gastos = lazy(() => import('@/pages/Gastos'))
const Ingresos = lazy(() => import('@/pages/Ingresos'))
const Automatizaciones = lazy(() => import('@/pages/Automatizaciones'))
const CapturasAutomaticas = lazy(() => import('@/pages/CapturasAutomaticas'))
const Configuracion = lazy(() => import('@/pages/Configuracion'))
const DeudasYReposiciones = lazy(() => import('@/pages/DeudasYReposiciones'))
const Reservas = lazy(() => import('@/pages/Reservas'))
const Recordatorios = lazy(() => import('@/pages/Recordatorios'))
const Ajustes = lazy(() => import('@/pages/Ajustes'))
const Cuentas = lazy(() => import('@/pages/Cuentas'))
const Transferencias = lazy(() => import('@/pages/Transferencias'))
const CalendarioFinanciero = lazy(() => import('@/pages/CalendarioFinanciero'))
const LaboratorioIA = lazy(() => import('@/pages/LaboratorioIA'))
const ImportarExtracto = lazy(() => import('@/pages/ImportarExtracto'))
const Patrimonio = lazy(() => import('@/pages/Patrimonio'))
const MeLoPuedoPermitir = lazy(() => import('@/pages/MeLoPuedoPermitir'))
const showAiLab = import.meta.env.VITE_FINANCE_AI_LAB_ENABLED === 'true'

const primaryItems = [
  { name: 'Dashboard', label: 'Inicio', icon: Home },
  { name: 'Gastos', label: 'Gastos', icon: Receipt },
  { name: 'Movimientos pendientes', label: 'Revisar', icon: Inbox },
  { name: 'Calendario', label: 'Calendario', icon: CalendarDays },
  { name: 'Mas', label: 'Más', icon: MoreHorizontal },
]

const primaryPages = [
  'Dashboard',
  'Gastos',
  'Movimientos pendientes',
  'Calendario',
]

// Orden para decidir si una transición avanza o vuelve: las pantallas del menú
// «Más» van después de las de la barra inferior.
const pageOrder = (page) => {
  const index = primaryPages.indexOf(page)
  return index === -1 ? primaryPages.length : index
}

// Menú «Más» del móvil. Inicio, Gastos, Revisar y Calendario ya están en la barra
// inferior, así que aquí solo aparece el resto, agrupado y con una línea de ayuda.
const ICON_TONES = {
  emerald: 'bg-emerald-500/15 text-emerald-300',
  sky: 'bg-sky-500/15 text-sky-300',
  violet: 'bg-violet-500/15 text-violet-300',
  amber: 'bg-amber-500/15 text-amber-300',
  rose: 'bg-rose-500/15 text-rose-300',
  slate: 'bg-slate-800 text-slate-200',
}

const mobileSections = [
  {
    title: 'Dinero',
    items: [
      {
        name: 'Ingresos',
        description: 'Nóminas, ventas y cobros',
        icon: TrendingUp,
        tone: 'emerald',
      },
      {
        name: 'Cuentas',
        description: 'Bancos, tarjetas y efectivo',
        icon: Landmark,
        tone: 'sky',
      },
      {
        name: 'Transferencias',
        description: 'Entre tus propias cuentas',
        icon: ArrowLeftRight,
        tone: 'sky',
      },
      {
        name: 'Reservas',
        description: 'Dinero que has apartado',
        icon: Wallet,
        tone: 'violet',
      },
      {
        name: 'Mi patrimonio',
        description: 'Inversiones y compraventa',
        icon: LineChart,
        tone: 'emerald',
      },
      {
        name: 'Deudas y reposiciones',
        label: 'Deudas y préstamos',
        description: 'Lo que te deben y lo que debes',
        icon: CircleDollarSign,
        tone: 'rose',
      },
    ],
  },
  {
    title: 'Planificación y herramientas',
    items: [
      {
        name: 'Me lo puedo permitir',
        label: '¿Me lo puedo permitir?',
        description: 'Comprueba una compra antes de hacerla',
        icon: Sparkles,
        tone: 'emerald',
      },
      {
        name: 'Gestión financiera',
        label: 'Presupuestos y pagos fijos',
        description: 'Incluye compras a cuotas',
        icon: PieChart,
        tone: 'amber',
      },
      {
        name: 'Recordatorios',
        description: 'Pagos, cuotas y presupuestos',
        icon: BellRing,
        tone: 'amber',
      },
      {
        name: 'Importar extracto',
        description: 'Sube el PDF o CSV de tu banco',
        icon: FileUp,
        tone: 'emerald',
      },
      ...(showAiLab
        ? [
            {
              name: 'Laboratorio de IA',
              description: 'Prueba la clasificación inteligente',
              icon: BrainCircuit,
              tone: 'violet',
            },
          ]
        : []),
    ],
  },
]

function PageContent({ activePage, onNavigate, attentionCounts, onAdd }) {
  if (activePage === 'Dashboard')
    return (
      <Dashboard
        onNavigate={onNavigate}
        onAdd={onAdd}
        pendingCount={Number(attentionCounts['Movimientos pendientes'] || 0)}
      />
    )
  if (activePage === 'Gastos') return <Gastos />
  if (activePage === 'Ingresos') return <Ingresos />
  if (activePage === 'Ajustes')
    return <Ajustes onNavigate={onNavigate} attentionCounts={attentionCounts} />
  if (activePage === 'Recordatorios') return <Recordatorios />
  if (activePage === 'Automatizaciones')
    return <Automatizaciones onNavigate={onNavigate} />
  if (activePage === 'Movimientos pendientes')
    return <CapturasAutomaticas onNavigate={onNavigate} />
  if (activePage === 'Gestión financiera') return <Configuracion />
  if (activePage === 'Cuentas') return <Cuentas />
  if (activePage === 'Transferencias') return <Transferencias />
  if (activePage === 'Calendario')
    return <CalendarioFinanciero onNavigate={onNavigate} />
  if (activePage === 'Laboratorio de IA' && showAiLab) return <LaboratorioIA />
  if (activePage === 'Deudas y reposiciones') return <DeudasYReposiciones />
  if (activePage === 'Reservas') return <Reservas />
  if (activePage === 'Importar extracto') return <ImportarExtracto />
  if (activePage === 'Mi patrimonio') return <Patrimonio />
  if (activePage === 'Me lo puedo permitir')
    return <MeLoPuedoPermitir onNavigate={onNavigate} onAdd={onAdd} />
  return <Dashboard />
}

function LoadingView() {
  return (
    <div
      role="status"
      className="mx-auto flex min-h-64 max-w-7xl items-center justify-center"
    >
      <div className="w-full max-w-md animate-pulse space-y-3">
        <div className="h-5 w-40 rounded-lg bg-slate-800" />
        <div className="h-3 w-64 max-w-full rounded-lg bg-slate-800/80" />
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-36 rounded-2xl border border-slate-800 bg-slate-900/60" />
          <div className="h-36 rounded-2xl border border-slate-800 bg-slate-900/60" />
        </div>
      </div>
    </div>
  )
}

export default function Layout({ onSignOut }) {
  const [activePage, setActivePage] = useState('Dashboard')
  const activePageRef = useRef(activePage)

  // El widget de saldo se recalcula tras guardar algo en cualquier pantalla y
  // al salir de la app, no solo cuando Inicio está abierto.
  useEffect(() => {
    const refresh = () => refreshBalanceWidget()
    const onHidden = () => {
      if (document.visibilityState === 'hidden') refreshBalanceWidget(0)
    }
    const unsubscribe = subscribeFeedback(({ tone }) => {
      if (tone !== 'error') refresh()
    })
    window.addEventListener('finanzas:data-changed', refresh)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      unsubscribe()
      window.removeEventListener('finanzas:data-changed', refresh)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [])
  const [pageDirection, setPageDirection] = useState('none')
  activePageRef.current = activePage
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)
  const {
    counts: attentionCounts,
    total: attentionTotal,
    markViewed,
    ready: attentionReady,
  } = useSettingsAttention()
  const displayName = useDisplayName()

  useEffect(() => {
    if (!attentionReady) return
    markViewed(activePage)
  }, [activePage, attentionReady, markViewed])

  const abrirMenuMas = useCallback(() => {
    if (mobileMoreOpen) return
    window.history.pushState(
      { ...(window.history.state || {}), finanzasMoreMenu: true },
      '',
      window.location.href,
    )
    setMobileMoreOpen(true)
  }, [mobileMoreOpen])

  const cerrarMenuMas = useCallback(() => {
    if (window.history.state?.finanzasMoreMenu) {
      window.history.back()
    }
    setMobileMoreOpen(false)
  }, [])

  useEffect(() => {
    if (!mobileMoreOpen) return undefined

    const onBack = () => setMobileMoreOpen(false)
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        cerrarMenuMas()
      }
    }

    window.addEventListener('popstate', onBack)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('popstate', onBack)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileMoreOpen, cerrarMenuMas])

  const pageHistoryRef = useRef(null)
  if (!pageHistoryRef.current) pageHistoryRef.current = createPageHistory()

  const cambiarPagina = useCallback(
    (page, { fromBack = false } = {}) => {
      if (page === 'Mas') {
        if (mobileMoreOpen) cerrarMenuMas()
        else abrirMenuMas()
        return
      }
      cerrarMenuMas()
      const legacyDebtRoute = page === 'Deudas'
      const legacyReplenishmentRoute = page === 'Compromisos'
      const targetPage =
        legacyDebtRoute || legacyReplenishmentRoute
          ? 'Deudas y reposiciones'
          : page

      if (targetPage !== activePageRef.current) {
        haptic('selection')
        if (!fromBack)
          pageHistoryRef.current.visit(activePageRef.current, targetPage)
        setPageDirection(
          fromBack || pageOrder(targetPage) < pageOrder(activePageRef.current)
            ? 'back'
            : 'forward',
        )
      }
      setActivePage(targetPage)
      window.scrollTo({ top: 0, behavior: 'smooth' })

      if (legacyDebtRoute || legacyReplenishmentRoute) {
        const eventName = legacyReplenishmentRoute
          ? 'finanzas:show-replenishments'
          : 'finanzas:show-debts'
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() => {
            window.dispatchEvent(new Event(eventName))
          }),
        )
      }
    },
    [mobileMoreOpen, abrirMenuMas, cerrarMenuMas],
  )

  // Botón «atrás» de Android: primero cierra lo que esté abierto, luego vuelve a
  // la pantalla anterior y, ya en Inicio, deja que MainActivity decida salir.
  const mobileMoreOpenRef = useRef(mobileMoreOpen)
  mobileMoreOpenRef.current = mobileMoreOpen
  useEffect(() => {
    window.__finanzasBack = () => {
      if (closeTopLayer()) return true
      if (mobileMoreOpenRef.current) {
        cerrarMenuMas()
        return true
      }
      const previous = pageHistoryRef.current.back(activePageRef.current)
      if (!previous) return false
      cambiarPagina(previous, { fromBack: true })
      return true
    }
    return () => {
      delete window.__finanzasBack
    }
  }, [cambiarPagina, cerrarMenuMas])

  // Otras partes de la app (por ejemplo, Primeros pasos) pueden abrir una pantalla.
  useEffect(() => {
    const openPage = (event) => {
      if (typeof event.detail === 'string') cambiarPagina(event.detail)
    }
    window.addEventListener('finanzas:open-page', openPage)
    return () => window.removeEventListener('finanzas:open-page', openPage)
  }, [cambiarPagina])
  // Los accesos rápidos del icono y del widget abren un movimiento nuevo.
  const abrirNuevoRef = useRef(null)
  useEffect(() => {
    if (!isFinanzasAndroid()) return undefined
    let active = true
    let reading = false

    const consumeRoute = async () => {
      if (reading || !active) return
      reading = true
      try {
        const payload = await consumePendingNotificationNavigation()
        if (!active || !payload?.route) return
        if (payload.route === 'new-expense') {
          void abrirNuevoRef.current?.('expense')
        } else if (payload.route === 'new-income') {
          void abrirNuevoRef.current?.('income')
        } else if (payload.route === 'voice-expense') {
          // El formulario empieza a escuchar en cuanto aparece.
          window.__finanzasStartVoiceEntry = true
          void abrirNuevoRef.current?.('expense')
        } else if (
          payload.route === 'income-review' ||
          payload.route === 'review'
        ) {
          cambiarPagina('Movimientos pendientes')
        } else if (payload.route === 'budgets') {
          cambiarPagina('Gestión financiera')
        } else if (payload.route === 'incomes') {
          cambiarPagina('Ingresos')
        } else if (payload.route === 'commitments') {
          cambiarPagina('Deudas y reposiciones')
          window.requestAnimationFrame(() =>
            window.requestAnimationFrame(() => {
              window.dispatchEvent(new Event('finanzas:show-replenishments'))
            }),
          )
        } else if (payload.route === 'accounts') {
          cambiarPagina('Cuentas')
        } else if (payload.route === 'reminders') {
          cambiarPagina('Recordatorios')
        } else if (payload.route === 'expenses') {
          cambiarPagina('Gastos')
          window.__finanzasPendingExpenseFocus = payload
          window.requestAnimationFrame(() =>
            window.requestAnimationFrame(() => {
              window.dispatchEvent(
                new CustomEvent('finanzas:focus-expense', { detail: payload }),
              )
            }),
          )
        }
        window.dispatchEvent(new Event('finanzas:attention-refresh'))
      } catch (error) {
        console.warn(
          'No se pudo abrir el destino de la notificación:',
          error?.message || error,
        )
      } finally {
        reading = false
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void consumeRoute()
    }
    void consumeRoute()
    window.addEventListener('focus', consumeRoute)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.removeEventListener('focus', consumeRoute)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [cambiarPagina])

  const abrirNuevoMovimiento = async (tipo = 'expense') => {
    const esIngreso = tipo === 'income'
    const pagina = esIngreso ? 'Ingresos' : 'Gastos'
    const evento = esIngreso
      ? 'finanzas:open-new-income'
      : 'finanzas:open-new-expense'

    if (esIngreso) {
      await import('@/pages/Ingresos')
    } else {
      await import('@/pages/Gastos')
    }

    cambiarPagina(pagina)
    // La pantalla recoge el pedido al montarse o con el evento, lo que llegue antes.
    requestCreate(evento)
    window.setTimeout(() => window.dispatchEvent(new Event(evento)), 0)
  }

  abrirNuevoRef.current = abrirNuevoMovimiento

  return (
    <div className="app-shell min-h-screen text-slate-100 lg:flex">
      <Sidebar
        activePage={activePage}
        setActivePage={cambiarPagina}
        attentionCount={attentionCounts.Ajustes || 0}
      />

      <div className="min-w-0 flex-1">
        {/* En móvil, Inicio lleva su propia cabecera (saludo, avisos y botón de añadir). */}
        <div
          className={
            activePage === 'Dashboard' ? 'hidden lg:contents' : 'contents'
          }
        >
          <Navbar
            activePage={activePage}
            onAdd={abrirNuevoMovimiento}
            onSignOut={onSignOut}
          />
        </div>

        <main className="app-main mx-auto min-w-0 w-full max-w-[1760px] px-3 pb-28 pt-5 sm:px-5 md:px-7 md:pt-7 lg:px-8 lg:pb-10 2xl:px-10">
          <div
            key={activePage}
            className={'finance-page finance-page--' + pageDirection}
          >
            <Suspense fallback={<LoadingView />}>
              <PageContent
                activePage={activePage}
                onNavigate={cambiarPagina}
                attentionCounts={attentionCounts}
                onAdd={abrirNuevoMovimiento}
              />
            </Suspense>
          </div>
        </main>
      </div>

      {mobileMoreOpen && (
        <div className="mobile-more-backdrop lg:hidden" onClick={cerrarMenuMas}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-more-title"
            className="mobile-more-sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="mobile-more-title"
                className="text-[22px] font-bold tracking-tight text-slate-100"
              >
                Más
              </h2>
              <button
                type="button"
                onClick={cerrarMenuMas}
                aria-label="Cerrar menú"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => cambiarPagina('Ajustes')}
              className="mt-4 flex min-h-[4.25rem] w-full items-center gap-3 rounded-2xl border border-white/[0.06] bg-slate-900 px-3.5 py-3 text-left transition-colors hover:bg-slate-800/60"
            >
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-700 text-base font-semibold text-slate-100"
              >
                {(displayName || 'F').charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-slate-100">
                  {displayName || 'Tu perfil'}
                </span>
                <span className="block truncate text-xs text-slate-400">
                  Perfil y ajustes · categorías, bancos y privacidad
                </span>
              </span>
              {Number(attentionCounts.Ajustes || 0) > 0 && (
                <span
                  aria-label={
                    attentionCounts.Ajustes +
                    (attentionCounts.Ajustes === 1
                      ? ' pendiente sin revisar'
                      : ' pendientes sin revisar')
                  }
                  className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/15 px-2 text-xs font-semibold tabular-nums text-amber-300"
                >
                  {attentionCounts.Ajustes > 99
                    ? '99+'
                    : attentionCounts.Ajustes}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
            {mobileSections.map((section) => {
              // No mostrar en el menú el destino que ya está abierto: evita un acceso redundante.
              const visibleItems = section.items.filter(
                (item) => item.name !== activePage,
              )
              if (visibleItems.length === 0) return null
              return (
                <div key={section.title}>
                  <h3 className="mb-1.5 mt-[22px] px-1 text-xs font-semibold text-slate-400">
                    {section.title}
                  </h3>
                  <nav
                    aria-label={section.title}
                    className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900"
                  >
                    {visibleItems.map((item, index) => {
                      const ItemIcon = item.icon
                      const itemAttention = Number(
                        attentionCounts[item.name] || 0,
                      )
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => cambiarPagina(item.name)}
                          className={
                            'group flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-800/60 ' +
                            (index > 0 ? 'border-t border-white/[0.05]' : '')
                          }
                        >
                          <span
                            className={
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] ' +
                              (ICON_TONES[item.tone] || ICON_TONES.slate)
                            }
                          >
                            <ItemIcon className="h-4 w-4" strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-slate-100">
                              {item.label || item.name}
                            </span>
                            {item.description && (
                              <span className="block truncate text-xs text-slate-400">
                                {item.description}
                              </span>
                            )}
                          </span>
                          {itemAttention > 0 && (
                            <span
                              aria-label={
                                itemAttention +
                                (itemAttention === 1
                                  ? ' pendiente sin revisar'
                                  : ' pendientes sin revisar')
                              }
                              className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/15 px-2 text-xs font-semibold tabular-nums text-amber-300"
                            >
                              {itemAttention > 99 ? '99+' : itemAttention}
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                      )
                    })}
                  </nav>
                </div>
              )
            })}
            <button
              type="button"
              onClick={() => {
                cerrarMenuMas()
                onSignOut?.()
              }}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-400/25 bg-transparent text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-500/10"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          </section>
        </div>
      )}

      <FeedbackToaster />
      <CelebrationLayer />
      <PullToRefresh />

      <nav aria-label="Navegación móvil" className="app-bottom-nav lg:hidden">
        <span
          aria-hidden="true"
          className="mobile-nav-indicator"
          style={{
            '--nav-index':
              mobileMoreOpen || !primaryPages.includes(activePage)
                ? 4
                : primaryPages.indexOf(activePage),
          }}
        />
        {primaryItems.map((item) => {
          const Icon = item.icon
          const active =
            item.name === 'Mas'
              ? mobileMoreOpen || !primaryPages.includes(activePage)
              : activePage === item.name && !mobileMoreOpen
          const reviewCount = Number(
            attentionCounts['Movimientos pendientes'] || 0,
          )
          const badge =
            item.name === 'Movimientos pendientes'
              ? reviewCount
              : item.name === 'Mas'
                ? Math.max(0, attentionTotal - reviewCount)
                : 0
          return (
            <button
              key={item.name}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-expanded={item.name === 'Mas' ? mobileMoreOpen : undefined}
              aria-label={
                badge > 0
                  ? item.label + ', ' + badge + ' por revisar'
                  : undefined
              }
              onClick={() => cambiarPagina(item.name)}
              className={'mobile-nav-item ' + (active ? 'is-active' : '')}
            >
              <span className="relative inline-flex">
                <Icon
                  className="h-[22px] w-[22px]"
                  strokeWidth={active ? 2.1 : 1.8}
                />
                {badge > 0 && (
                  <span
                    className={
                      'absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none ' +
                      (item.name === 'Mas'
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-400 text-slate-950')
                    }
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
