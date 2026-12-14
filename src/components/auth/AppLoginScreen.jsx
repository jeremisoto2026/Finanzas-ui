import { useState } from 'react'
import {
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import AnimatedLogo from '@/components/ui/AnimatedLogo'
import GoogleMark from '@/components/auth/GoogleMark'
import { useAuthForm } from '@/components/auth/useAuthForm'

/**
 * Pantalla de acceso de la APK: el logo se dibuja, aparece el nombre y el
 * formulario sube por partes. Sin la página de presentación de la web.
 */
export default function AppLoginScreen({
  signIn,
  signUp,
  signInWithGoogle,
  initialMode = 'signin',
}) {
  const form = useAuthForm({ signIn, signUp, signInWithGoogle, initialMode })
  const [showPassword, setShowPassword] = useState(false)
  const signin = form.mode === 'signin'

  return (
    <main className="app-login relative flex min-h-[100dvh] flex-col overflow-hidden bg-[#0b0e12] text-slate-100">
      <div className="app-login-glow" aria-hidden="true">
        <span className="app-login-glow-a" />
        <span className="app-login-glow-b" />
      </div>

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-6 pt-10">
        <header className="flex flex-col items-center text-center">
          <AnimatedLogo size={84} className="app-login-logo" />
          <h1 className="app-login-step mt-5 text-[1.75rem] font-semibold tracking-[-0.03em] text-white [--step:0]">
            Finanzas
          </h1>
          <p className="app-login-step mt-1.5 max-w-[17rem] text-balance text-sm text-slate-400 [--step:1]">
            Tus cuentas claras. Tus decisiones, más tranquilas.
          </p>
        </header>

        <section
          className="app-login-step mt-9 [--step:2]"
          aria-labelledby="app-login-title"
        >
          <div
            role="tablist"
            aria-label="Tipo de acceso"
            className="relative grid grid-cols-2 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-1"
          >
            <span
              aria-hidden="true"
              className="app-login-thumb absolute bottom-1 left-1 top-1 rounded-xl bg-slate-800 shadow-md shadow-black/30"
              style={{
                transform: signin ? 'translateX(0)' : 'translateX(100%)',
              }}
            />
            {[
              ['signin', 'Entrar'],
              ['signup', 'Crear cuenta'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={form.mode === value}
                onClick={() => form.changeMode(value)}
                className={
                  'relative z-10 min-h-11 rounded-xl text-sm font-semibold transition-colors ' +
                  (form.mode === value ? 'text-white' : 'text-slate-400')
                }
              >
                {label}
              </button>
            ))}
          </div>

          <h2 id="app-login-title" className="sr-only">
            {signin ? 'Iniciar sesión' : 'Crear cuenta'}
          </h2>
          <p
            key={form.mode}
            className="finance-drop-in mt-5 text-center text-sm text-slate-400"
          >
            {signin
              ? 'Hola de nuevo. Entra para ver tu dinero.'
              : 'Crea tu cuenta en menos de un minuto.'}
          </p>

          <button
            type="button"
            disabled={form.busy}
            onClick={form.continueWithGoogle}
            className="app-login-press mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-slate-100 px-4 text-[15px] font-semibold text-slate-900 shadow-lg shadow-black/25 disabled:opacity-60"
          >
            <GoogleMark />
            Continuar con Google
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
            <span className="h-px flex-1 bg-white/[0.07]" />o con tu correo
            <span className="h-px flex-1 bg-white/[0.07]" />
          </div>

          <form onSubmit={form.submit} className="space-y-3" noValidate>
            <label className="app-login-field">
              <span className="sr-only">Correo electrónico</span>
              <Mail className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(event) => form.setEmail(event.target.value)}
                placeholder="Correo electrónico"
              />
            </label>
            <label className="app-login-field">
              <span className="sr-only">Contraseña</span>
              <LockKeyhole
                className="h-[18px] w-[18px] shrink-0"
                aria-hidden="true"
              />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={signin ? 'current-password' : 'new-password'}
                minLength={8}
                required
                value={form.password}
                onChange={(event) => form.setPassword(event.target.value)}
                placeholder={signin ? 'Contraseña' : 'Contraseña (mínimo 8)'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                }
                aria-pressed={showPassword}
                data-no-ripple
                className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-white/5"
              >
                {showPassword ? (
                  <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>
            </label>

            {form.error && (
              <p
                key={form.error}
                role="alert"
                className="finance-shake rounded-2xl border border-rose-800/50 bg-rose-950/30 px-4 py-3 text-sm leading-5 text-rose-200"
              >
                {form.error}
              </p>
            )}
            {form.notice && (
              <p
                role="status"
                className="finance-drop-in rounded-2xl border border-emerald-800/50 bg-emerald-950/30 px-4 py-3 text-sm leading-5 text-emerald-200"
              >
                {form.notice}
              </p>
            )}

            <button
              type="submit"
              disabled={form.busy}
              className="app-login-press !mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-[15px] font-semibold text-slate-950 shadow-lg shadow-emerald-950/40 disabled:opacity-70"
            >
              {form.busy && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {form.busy
                ? signin
                  ? 'Entrando…'
                  : 'Creando tu cuenta…'
                : signin
                  ? 'Entrar'
                  : 'Crear cuenta'}
            </button>
          </form>
        </section>
      </div>

      <footer className="app-login-step app-login-footer relative flex items-center justify-center gap-2 px-6 text-xs text-slate-500 [--step:3]">
        <ShieldCheck
          className="h-4 w-4 text-emerald-400/70"
          aria-hidden="true"
        />
        Acceso privado. Tus datos solo los ves tú.
      </footer>
    </main>
  )
}
