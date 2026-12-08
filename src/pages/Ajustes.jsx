import { useState } from 'react'
import AppLockSettings from '@/components/AppLockSettings'
import AiProcessingConsentSettings from '@/components/AiProcessingConsentSettings'
import AccountDataPrivacySettings from '@/components/AccountDataPrivacySettings'
import BackupRestore from '@/components/BackupRestore'
import CategoryManager from '@/components/CategoryManager'
import CapturasAutomaticas from '@/pages/CapturasAutomaticas'
import { useAuth } from '@/contexts/AuthContext'
import { useDisplayName } from '@/hooks/useDisplayName'
import { isFinanzasAndroid } from '@/lib/native-captures'
import {
  ArrowLeft,
  BrainCircuit,
  ChevronRight,
  Database,
  Landmark,
  LockKeyhole,
  Tag,
} from 'lucide-react'

// Ajustes se muestra como un menú corto: cada apartado se abre en su propia
// pantalla para no apilar todo en una página muy larga.
const SECTIONS = [
  {
    id: 'categorias',
    title: 'Categorías',
    description: 'Crea, edita o archiva tus categorías',
    icon: Tag,
    tone: 'bg-emerald-500/15 text-emerald-300',
    ownHeader: true,
  },
  {
    id: 'bancos',
    title: 'Apps del banco',
    description: 'Aplicaciones autorizadas y sus cuentas',
    icon: Landmark,
    tone: 'bg-sky-500/15 text-sky-300',
    attentionKey: 'Ajustes',
    androidOnly: true,
  },
  {
    id: 'ia',
    title: 'Inteligencia artificial',
    description: 'Consentimiento y datos que se envían',
    icon: BrainCircuit,
    tone: 'bg-violet-500/15 text-violet-300',
  },
  {
    id: 'bloqueo',
    title: 'Bloqueo de la aplicación',
    description: 'Huella, rostro o PIN del dispositivo',
    icon: LockKeyhole,
    tone: 'bg-amber-500/15 text-amber-300',
    androidOnly: true,
  },
  {
    id: 'datos',
    title: 'Tus datos',
    description: 'Copia de seguridad, restaurar o eliminar',
    icon: Database,
    tone: 'bg-rose-500/15 text-rose-300',
  },
]

function SectionContent({ id }) {
  if (id === 'categorias')
    return (
      <section
        aria-label="Categorías"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 p-3 sm:p-5"
      >
        <CategoryManager />
      </section>
    )
  if (id === 'bancos')
    return (
      <section
        aria-label="Aplicaciones bancarias"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 p-3 sm:p-5"
      >
        <CapturasAutomaticas mode="settings" />
      </section>
    )
  if (id === 'ia') return <AiProcessingConsentSettings />
  if (id === 'datos')
    return (
      <div className="space-y-4">
        <AccountDataPrivacySettings />
        <BackupRestore />
      </div>
    )
  if (id === 'bloqueo')
    return (
      <section
        aria-label="Seguridad y privacidad"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900"
      >
        <p className="border-b border-white/[0.06] px-4 py-3 text-[11px] leading-5 text-slate-400 sm:px-5">
          Protege tus datos cuando alguien tenga acceso a tu dispositivo.
        </p>
        <div className="px-3 py-4 sm:px-5">
          <AppLockSettings />
        </div>
      </section>
    )
  return null
}

export default function Ajustes({ attentionCounts = {} }) {
  const { user } = useAuth()
  const [openSection, setOpenSection] = useState(null)
  // En la web se ocultan los apartados que solo funcionan en la APK Android.
  const sections = SECTIONS.filter(
    (section) => !section.androidOnly || isFinanzasAndroid(),
  )
  const current = sections.find((section) => section.id === openSection)
  const displayName = useDisplayName()

  if (current) {
    return (
      <main className="mx-auto w-full max-w-3xl space-y-3 pb-8">
        <button
          type="button"
          onClick={() => setOpenSection(null)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg pr-3 text-sm font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Ajustes
        </button>
        {!current.ownHeader && (
          <h2 className="px-1 text-base font-semibold text-slate-100">
            {current.title}
          </h2>
        )}
        <SectionContent id={current.id} />
      </main>
    )
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 pb-8">
      <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-slate-900 px-3.5 py-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-700 text-base font-semibold text-slate-100"
        >
          {(displayName || user?.email || 'F').charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-slate-100">
            {displayName || 'Tu perfil'}
          </span>
          {user?.email && (
            <span className="block truncate text-xs text-slate-500">
              {user.email}
            </span>
          )}
        </span>
      </div>

      <nav
        aria-label="Apartados de ajustes"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900"
      >
        {sections.map((section, index) => {
          const Icon = section.icon
          const attention = section.attentionKey
            ? Number(attentionCounts[section.attentionKey] || 0)
            : 0
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => setOpenSection(section.id)}
              className={
                'flex min-h-14 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-800/60 ' +
                (index > 0 ? 'border-t border-white/[0.05]' : '')
              }
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] ${section.tone}`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-slate-100">
                  {section.title}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {section.description}
                </span>
              </span>
              {attention > 0 && (
                <span
                  aria-label={
                    attention +
                    (attention === 1
                      ? ' pendiente sin revisar'
                      : ' pendientes sin revisar')
                  }
                  className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/15 px-2 text-xs font-semibold tabular-nums text-amber-300"
                >
                  {attention > 99 ? '99+' : attention}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </button>
          )
        })}
      </nav>

      <p className="px-1 text-[11px] leading-5 text-slate-400">
        Estos ajustes no modifican cuentas, movimientos, saldos, deudas ni
        reservas.
      </p>
    </main>
  )
}
