import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDownCircle,
  LogOut,
  Plus,
  Receipt,
  ChevronDown,
  Sparkles,
} from 'lucide-react'

const pageMeta = {
  Dashboard: {
    title: 'Resumen financiero',
    section: 'INICIO',
    description: 'Consulta tus saldos, compromisos y evolución.',
  },
  Gastos: {
    title: 'Gastos',
    section: 'MOVIMIENTOS',
    description: 'Controla las salidas de dinero de tus cuentas.',
  },
  Ingresos: {
    title: 'Ingresos',
    section: 'MOVIMIENTOS',
    description: 'Consulta y registra las entradas de dinero.',
  },
  Ajustes: {
    title: 'Ajustes',
    section: 'SISTEMA',
    description: 'Gestiona aplicaciones bancarias, permisos y seguridad.',
  },
  Calendario: {
    title: 'Calendario financiero',
    section: 'PLANIFICACIÓN',
    description: 'Consulta pagos, cuotas y fechas importantes.',
  },
  Cuentas: {
    title: 'Cuentas y saldos',
    section: 'CUENTAS',
    description: 'Revisa dónde está tu dinero.',
  },
  Transferencias: {
    title: 'Transferencias',
    section: 'CUENTAS',
    description: 'Mueve dinero entre tus propias cuentas.',
  },
  'Deudas y reposiciones': {
    title: 'Deudas y reposiciones',
    section: 'SEGUIMIENTO',
    description: 'Controla importes pendientes y dinero adelantado.',
  },
  Reservas: {
    title: 'Reservas de dinero',
    section: 'SEGUIMIENTO',
    description: 'Organiza el dinero que has apartado.',
  },
  Recordatorios: {
    title: 'Avisos y recordatorios',
    section: 'SISTEMA',
    description: 'Gestiona las notificaciones que recibes.',
  },
  'Movimientos pendientes': {
    title: 'Movimientos pendientes',
    section: 'MOVIMIENTOS',
    description: 'Revisa y confirma ingresos y gastos detectados.',
  },
  'Importar extracto': {
    title: 'Importar extracto',
    section: 'MOVIMIENTOS',
    description: 'Añade movimientos desde el CSV de tu banco.',
  },
  'Gestión financiera': {
    title: 'Pagos y presupuestos',
    section: 'PLANIFICACIÓN',
    description: 'Organiza cuotas, pagos fijos y límites de gasto.',
  },
  'Me lo puedo permitir': {
    title: '¿Me lo puedo permitir?',
    section: 'PLANIFICACIÓN',
    description: 'Comprueba cómo te afecta una compra antes de hacerla.',
  },
}

export default function Navbar({ onAdd, onSignOut, activePage = 'Dashboard' }) {
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 12 })
  const addButtonRef = useRef(null)
  const addMenuRef = useRef(null)
  const currentPage = pageMeta[activePage] || pageMeta.Dashboard
  const [scrolled, setScrolled] = useState(false)

  // Al bajar, la barra se compacta: título algo menor, sombra y «Añadir» se
  // queda en solo el +. Solo cambia la barra; el contenido no salta.
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      setScrolled(window.scrollY > 16)
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.cancelAnimationFrame(frame)
    }
  }, [])

  const openAddMenu = () => {
    const rect = addButtonRef.current?.getBoundingClientRect()
    if (rect) {
      setMenuPosition({
        top: Math.round(rect.bottom + 10),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      })
    }
    setAddMenuOpen((open) => !open)
  }

  useEffect(() => {
    if (!addMenuOpen) return undefined
    const closeOnOutsidePress = (event) => {
      if (
        !addMenuRef.current?.contains(event.target) &&
        !addButtonRef.current?.contains(event.target)
      ) {
        setAddMenuOpen(false)
      }
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setAddMenuOpen(false)
    }
    const closeOnViewportChange = () => setAddMenuOpen(false)
    document.addEventListener('pointerdown', closeOnOutsidePress)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', closeOnViewportChange)
    window.addEventListener('scroll', closeOnViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', closeOnViewportChange)
      window.removeEventListener('scroll', closeOnViewportChange, true)
    }
  }, [addMenuOpen])

  const seleccionarMovimiento = (tipo) => {
    setAddMenuOpen(false)
    onAdd?.(tipo)
  }

  const addMenu = addMenuOpen
    ? createPortal(
        <div
          ref={addMenuRef}
          id="finanzas-quick-add-menu"
          role="menu"
          aria-label="Añadir movimiento"
          className="finance-pop-in"
          style={{
            transformOrigin: 'top right',
            position: 'fixed',
            top: menuPosition.top,
            right: menuPosition.right,
            zIndex: 2147483000,
            width: 'min(19rem, calc(100vw - 1.5rem))',
            boxSizing: 'border-box',
            padding: '12px',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            backgroundColor: '#12161c',
            backgroundImage: 'none',
            color: '#f8fafc',
            opacity: 1,
            filter: 'none',
            isolation: 'isolate',
            boxShadow:
              '0 24px 64px rgba(0,0,0,.72), 0 4px 14px rgba(0,0,0,.35)',
            WebkitBackdropFilter: 'none',
            backdropFilter: 'none',
          }}
        >
          <div className="flex items-center gap-2 px-3 pb-2.5 pt-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p
                className="text-xs font-semibold"
                style={{ color: '#ffffff', opacity: 1 }}
              >
                Nuevo movimiento
              </p>
              <p className="text-xs" style={{ color: '#9aa4b2', opacity: 1 }}>
                Elige qué quieres registrar
              </p>
            </div>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => seleccionarMovimiento('expense')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition"
            style={{
              background: '#181d25',
              border: '1px solid rgba(255,255,255,0.07)',
              color: '#ffffff',
              opacity: 1,
            }}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <Receipt className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span
                className="block text-sm font-semibold"
                style={{ color: '#ffffff', opacity: 1 }}
              >
                Registrar gasto
              </span>
              <span
                className="mt-0.5 block text-xs"
                style={{ color: '#9aa4b2', opacity: 1 }}
              >
                Anotar una salida de dinero
              </span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => seleccionarMovimiento('income')}
            className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition"
            style={{
              background: '#181d25',
              border: '1px solid rgba(255,255,255,0.07)',
              color: '#ffffff',
              opacity: 1,
            }}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <ArrowDownCircle className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span
                className="block text-sm font-semibold"
                style={{ color: '#ffffff', opacity: 1 }}
              >
                Registrar ingreso
              </span>
              <span
                className="mt-0.5 block text-xs"
                style={{ color: '#9aa4b2', opacity: 1 }}
              >
                Anotar una entrada de dinero
              </span>
            </span>
          </button>
        </div>,
        document.body,
      )
    : null

  return (
    <>
      <header
        data-scrolled={scrolled ? '' : undefined}
        className="app-topbar sticky top-0 flex items-center justify-between gap-3 px-3 sm:px-5 lg:px-8"
      >
        <div className="min-w-0 flex-1">
          <p className="sr-only">Finanzas · {currentPage.section}</p>
          <h1 className="topbar-title truncate text-[17px] font-semibold tracking-tight text-slate-100 sm:text-lg">
            {currentPage.title}
          </h1>
          <p className="mt-0.5 hidden truncate text-xs text-slate-400 sm:block">
            {currentPage.description}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            ref={addButtonRef}
            type="button"
            onClick={openAddMenu}
            aria-haspopup="menu"
            aria-expanded={addMenuOpen}
            aria-controls="finanzas-quick-add-menu"
            className="topbar-add-button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold text-emerald-950 transition sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span className="topbar-add-label">Añadir</span>
            <ChevronDown
              className={
                'hidden h-3.5 w-3.5 opacity-75 transition sm:block ' +
                (addMenuOpen ? 'rotate-180' : '')
              }
            />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            /* En móvil, «Cerrar sesión» vive en el menú Más, lejos de «Añadir». */
            className="topbar-signout hidden h-11 w-11 lg:inline-flex items-center justify-center rounded-xl text-xs font-medium transition sm:w-auto sm:gap-2 sm:px-3"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden lg:inline">Salir</span>
          </button>
        </div>
      </header>
      {addMenu}
    </>
  )
}
