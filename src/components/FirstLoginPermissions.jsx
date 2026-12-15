import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BatteryCharging,
  BellRing,
  Check,
  Loader2,
  Power,
  ScanText,
  Smartphone,
} from 'lucide-react'
import { LocalNotifications } from '@capacitor/local-notifications'
import {
  getBackgroundReliability,
  isFinanzasAndroid,
  openAppNotificationSettings,
  openAutostartSettings,
  openNotificationAccessSettings,
  requestUnrestrictedBattery,
} from '@/lib/native-captures'
import { requestNativeReminderPermission } from '@/lib/native-reminders'
import {
  AUTOSTART_CONFIRMED_KEY,
  buildFirstRunPermissionSteps,
} from '@/lib/background-reliability'
import { haptic } from '@/lib/feedback'
import BankAppAuthorizationSetup from '@/components/BankAppAuthorizationSetup'

// v3 añade la batería y el inicio automático. Quien ya pasó por la v2 la ve una
// vez más solo si le falta alguno de esos pasos, y sin repetir la de bancos.
const KEY_PREFIX = 'finanzas:first-login-permissions:v3:'
const LEGACY_KEY_PREFIX = 'finanzas:first-login-permissions:v2:'

const readKey = (key) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
const writeKey = (key, value) => {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento, la bienvenida se cierra solo para esta sesión.
  }
}
const isHandled = (value) => ['completed', 'skipped'].includes(value)

const STEP_ICONS = {
  'avisos-app': BellRing,
  lectura: ScanText,
  bateria: BatteryCharging,
  autoinicio: Power,
}

/**
 * Bienvenida de Android tras el primer acceso: pide, uno detrás de otro, los
 * cuatro permisos que hacen falta para recordatorios y para detectar los
 * avisos del banco con la app cerrada. Cada paso se explica antes de abrir el
 * ajuste de Android y se vuelve a comprobar al regresar. Después, la elección
 * de bancos.
 */
export default function FirstLoginPermissions({ userId }) {
  const storageKey = KEY_PREFIX + userId
  const legacyKey = LEGACY_KEY_PREFIX + userId
  const upgrading = isHandled(readKey(legacyKey))
  const [visible, setVisible] = useState(
    () => isFinanzasAndroid() && !isHandled(readKey(storageKey)),
  )
  const [step, setStep] = useState('permissions')
  const [state, setState] = useState(null)
  const [autostartConfirmed, setAutostartConfirmed] = useState(
    () => readKey(AUTOSTART_CONFIRMED_KEY) === '1',
  )
  const [autostartOpened, setAutostartOpened] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const firstCheck = useRef(true)

  const finish = useCallback(
    (result = 'completed') => {
      writeKey(storageKey, result)
      writeKey(legacyKey, result)
      setVisible(false)
      window.dispatchEvent(new Event('finanzas:first-login-step-done'))
    },
    [storageKey, legacyKey],
  )

  const refresh = useCallback(async () => {
    try {
      const [notification, reliability] = await Promise.all([
        LocalNotifications.checkPermissions(),
        getBackgroundReliability(),
      ])
      const next = {
        ...reliability,
        notificationStatus: notification.display || 'prompt',
      }
      setState(next)
      setError('')
      return next
    } catch (loadError) {
      setError(
        loadError?.message ||
          'No se pudieron comprobar los permisos del dispositivo.',
      )
      return null
    }
  }, [])

  useEffect(() => {
    if (!visible) return undefined
    let active = true
    const check = async () => {
      const current = await refresh()
      // Al actualizar desde la versión anterior no se molesta a quien ya lo
      // tiene todo activado.
      if (active && firstCheck.current && current && upgrading) {
        const { next } = buildFirstRunPermissionSteps(
          current,
          readKey(AUTOSTART_CONFIRMED_KEY) === '1',
        )
        if (!next) finish('completed')
      }
      firstCheck.current = false
    }
    void check()
    const onResume = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('focus', onResume)
    document.addEventListener('visibilitychange', onResume)
    return () => {
      active = false
      window.removeEventListener('focus', onResume)
      document.removeEventListener('visibilitychange', onResume)
    }
  }, [visible, refresh, upgrading, finish])

  const confirmAutostart = () => {
    writeKey(AUTOSTART_CONFIRMED_KEY, '1')
    setAutostartConfirmed(true)
    haptic('success')
  }

  const runStep = async (id) => {
    setBusy(id)
    setError('')
    try {
      if (id === 'avisos-app') {
        if (state?.notificationStatus === 'denied') {
          await openAppNotificationSettings()
        } else {
          const result = await requestNativeReminderPermission()
          if (result.display === 'granted') {
            haptic('success')
            window.dispatchEvent(
              new Event('finanzas:native-permissions-updated'),
            )
          }
        }
      }
      if (id === 'lectura') await openNotificationAccessSettings()
      if (id === 'bateria') await requestUnrestrictedBattery()
      if (id === 'autoinicio') {
        await openAutostartSettings()
        setAutostartOpened(true)
      }
      await refresh()
    } catch (stepError) {
      setError(stepError?.message || 'No se pudieron abrir los ajustes.')
    } finally {
      setBusy('')
    }
  }

  if (!visible) return null

  if (step === 'banks') {
    return (
      <div
        className="fixed inset-0 z-[100] overflow-y-auto bg-[#0b0e12]/[0.97] px-4 py-5 backdrop-blur-xl"
        style={{
          paddingTop:
            'calc(1.25rem + var(--safe-area-inset-top, env(safe-area-inset-top, 0px)))',
          paddingBottom:
            'calc(1.25rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))',
        }}
      >
        <div className="flex min-h-full items-center justify-center">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="first-login-bank-setup-title"
            className="w-full max-w-lg rounded-3xl border border-slate-700/80 bg-slate-900 p-5 shadow-2xl shadow-black/40 sm:p-7"
          >
            <div className="mb-5 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                Último paso
              </p>
              <h1
                id="first-login-bank-setup-title"
                className="mt-2 text-2xl font-bold tracking-tight text-white"
              >
                Configura tus bancos
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Selecciona BBVA, Revolut u otras aplicaciones financieras.
                Finanzas creará o reutilizará sus cuentas automáticamente.
              </p>
            </div>
            <BankAppAuthorizationSetup
              compact
              onComplete={() => finish('completed')}
            />
          </section>
        </div>
      </div>
    )
  }

  const { steps, next, doneCount, captureReady } = buildFirstRunPermissionSteps(
    state || {},
    autostartConfirmed,
  )
  const checking = state === null

  // Al terminar: la elección de bancos solo tiene sentido con la lectura de
  // avisos activada, y quien venía de la versión anterior ya la hizo.
  const continueFlow = () => {
    if (captureReady && !upgrading) setStep('banks')
    else finish('completed')
  }

  const primary = next
    ? {
        label:
          next.id === 'autoinicio' && autostartOpened
            ? 'Ya lo activé'
            : {
                'avisos-app': next.denied
                  ? 'Abrir ajustes de notificaciones'
                  : 'Permitir notificaciones',
                lectura: 'Activar lectura de avisos',
                bateria: 'Quitar límite de batería',
                autoinicio: 'Abrir inicio automático',
              }[next.id],
        onClick:
          next.id === 'autoinicio' && autostartOpened
            ? confirmAutostart
            : () => runStep(next.id),
      }
    : { label: 'Continuar', onClick: continueFlow }

  return (
    <div
      className="app-login fixed inset-0 z-[100] overflow-y-auto bg-[#0b0e12] text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-login-permissions-title"
    >
      <div className="app-login-glow" aria-hidden="true">
        <span className="app-login-glow-a" />
        <span className="app-login-glow-b" />
      </div>
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-6 pb-[calc(var(--finance-safe-area-bottom)+1.5rem)] pt-6">
        <div className="flex-1">
          <span className="intro-badge">
            <Smartphone
              className="h-7 w-7"
              strokeWidth={2}
              aria-hidden="true"
            />
          </span>
          <h1
            id="first-login-permissions-title"
            className="mt-6 text-balance text-[1.75rem] font-semibold leading-[1.15] tracking-[-0.025em] text-white"
          >
            Prepara tu <span className="text-emerald-300">móvil</span>
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
            Cuatro permisos para que los recordatorios te lleguen y los pagos se
            detecten aunque cierres Finanzas. Tú decides cuáles das.
          </p>

          <div
            className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"
            role="progressbar"
            aria-label="Permisos activados"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={doneCount}
          >
            <span
              className="block h-full rounded-full bg-emerald-400 transition-[width] duration-500"
              style={{ width: (doneCount / steps.length) * 100 + '%' }}
            />
          </div>
          <p className="mt-2 text-xs font-medium tabular-nums text-slate-400">
            {checking
              ? 'Comprobando…'
              : `${doneCount} de ${steps.length} activados`}
          </p>

          <ol className="mt-5 space-y-2.5">
            {steps.map((item, index) => {
              const Icon = STEP_ICONS[item.id] || Check
              const current = next?.id === item.id
              return (
                <li
                  key={item.id}
                  className={
                    'intro-rise rounded-3xl border p-4 transition-colors duration-300 ' +
                    (current
                      ? 'border-emerald-400/50 bg-emerald-400/[0.06]'
                      : 'border-white/[0.06] bg-[#12161c]')
                  }
                  style={{ '--i': index }}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={
                        'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors duration-300 ' +
                        (item.done
                          ? 'bg-emerald-400 text-slate-950'
                          : current
                            ? 'bg-emerald-400/15 text-emerald-300'
                            : 'bg-white/[0.05] text-slate-400')
                      }
                    >
                      {item.done ? (
                        <Check
                          className="intro-done-check h-5 w-5"
                          strokeWidth={3}
                          aria-hidden="true"
                        />
                      ) : (
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[15px] font-semibold text-slate-100">
                          {item.title}
                        </h2>
                        <span
                          className={
                            'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ' +
                            (checking
                              ? 'bg-white/[0.05] text-slate-400'
                              : item.done
                                ? 'bg-emerald-400/10 text-emerald-300'
                                : item.denied
                                  ? 'bg-rose-400/10 text-rose-300'
                                  : 'bg-amber-400/10 text-amber-300')
                          }
                        >
                          {checking
                            ? '…'
                            : item.done
                              ? item.manual
                                ? 'Confirmado'
                                : 'Activado'
                              : item.denied
                                ? 'Bloqueado'
                                : 'Pendiente'}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] leading-relaxed text-slate-400">
                        {item.text}
                      </p>
                      {!item.done && !current && !checking && (
                        <button
                          type="button"
                          onClick={() => runStep(item.id)}
                          disabled={busy !== ''}
                          className="-ml-2 mt-1 inline-flex min-h-11 items-center px-2 text-[13px] font-semibold text-emerald-300 disabled:opacity-50"
                        >
                          {item.action}
                        </button>
                      )}
                      {item.manual && !item.done && current && (
                        <p className="mt-2 text-xs leading-5 text-slate-500">
                          Android no deja comprobarlo. Cuando lo actives, pulsa
                          «Ya lo activé».
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-2xl border border-rose-400/20 bg-rose-950/30 p-3 text-[13px] leading-5 text-rose-200"
            >
              {error}
            </p>
          )}
        </div>

        <div className="space-y-2 pt-6">
          <button
            type="button"
            disabled={checking || busy !== ''}
            onClick={primary.onClick}
            className="intro-primary app-login-press inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[16px] font-semibold"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : null}
            {busy ? 'Abriendo ajustes…' : primary.label}
            {!busy && (
              <ArrowRight
                className="intro-primary-arrow h-5 w-5"
                aria-hidden="true"
              />
            )}
          </button>
          {next?.id === 'autoinicio' && autostartOpened && (
            <button
              type="button"
              onClick={() => runStep('autoinicio')}
              disabled={busy !== ''}
              className="flex min-h-11 w-full items-center justify-center text-sm font-medium text-slate-300"
            >
              Volver a abrir los ajustes
            </button>
          )}
          {next && (
            <button
              type="button"
              onClick={() =>
                captureReady ? continueFlow() : finish('skipped')
              }
              disabled={busy !== ''}
              className="flex min-h-11 w-full items-center justify-center text-sm font-medium text-slate-400"
            >
              {captureReady ? 'Seguir sin este paso' : 'Ahora no'}
            </button>
          )}
          <p className="pt-1 text-center text-xs leading-5 text-slate-500">
            Puedes cambiarlos cuando quieras en Ajustes → Apps del banco.
          </p>
        </div>
      </div>
    </div>
  )
}
