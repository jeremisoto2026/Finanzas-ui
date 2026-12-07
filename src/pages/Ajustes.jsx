import AppLockSettings from '@/components/AppLockSettings'
import AiProcessingConsentSettings from '@/components/AiProcessingConsentSettings'
import AccountDataPrivacySettings from '@/components/AccountDataPrivacySettings'
import CategoryManager from '@/components/CategoryManager'
import CapturasAutomaticas from '@/pages/CapturasAutomaticas'
import { LockKeyhole } from 'lucide-react'

export default function Ajustes() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 pb-8">
      <p className="text-[13px] leading-6 text-slate-400">
        Personaliza tus categorías, administra las aplicaciones bancarias
        autorizadas y protege tu espacio financiero.
      </p>

      <section
        aria-label="Categorías"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 p-3 sm:p-5"
      >
        <CategoryManager />
      </section>

      <section
        aria-label="Aplicaciones bancarias"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 p-3 sm:p-5"
      >
        <CapturasAutomaticas mode="settings" />
      </section>

      <AiProcessingConsentSettings />

      <AccountDataPrivacySettings />

      <section
        aria-label="Seguridad y privacidad"
        className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900"
      >
        <header className="flex items-start gap-3.5 border-b border-white/[0.06] px-4 py-5 sm:px-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-200">
            <LockKeyhole className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Bloqueo de la aplicación
            </h2>
            <p className="mt-1 text-[11px] leading-5 text-slate-400">
              Configura las opciones disponibles para proteger tus datos cuando
              alguien tenga acceso a tu dispositivo.
            </p>
          </div>
        </header>
        <div className="px-3 py-4 sm:px-5">
          <AppLockSettings />
        </div>
      </section>

      <p className="px-1 text-[11px] leading-5 text-slate-400">
        Estos ajustes no modifican cuentas, movimientos, saldos, deudas ni
        reservas.
      </p>
    </main>
  )
}
