import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react'
import {
  getBackgroundReliability,
  isFinanzasAndroid,
  openAutostartSettings,
  openNotificationAccessSettings,
  requestUnrestrictedBattery,
} from '@/lib/native-captures'
import {
  AUTOSTART_CONFIRMED_KEY,
  buildReliabilitySteps,
} from '@/lib/background-reliability'

const readConfirmed = () => {
  try {
    return window.localStorage.getItem(AUTOSTART_CONFIRMED_KEY) === '1'
  } catch {
    return false
  }
}

const writeConfirmed = (value) => {
  try {
    if (value) window.localStorage.setItem(AUTOSTART_CONFIRMED_KEY, '1')
    else window.localStorage.removeItem(AUTOSTART_CONFIRMED_KEY)
  } catch {
    // Sin almacenamiento local el paso solo se pierde al reiniciar.
  }
}

// Lista «Detección siempre activa»: comprueba lo que Android deja comprobar y
// lleva a cada ajuste. Se vuelve a leer al regresar de los ajustes del sistema.
export default function BackgroundDetectionChecklist() {
  const [state, setState] = useState(null)
  const [confirmed, setConfirmed] = useState(readConfirmed)
  const [busyStep, setBusyStep] = useState('')
  const [autostartOpened, setAutostartOpened] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      setState(await getBackgroundReliability())
    } catch (loadError) {
      setError(
        loadError?.message ||
          'No se pudo comprobar la detección en segundo plano.',
      )
    }
  }, [])

  useEffect(() => {
    if (!isFinanzasAndroid()) return undefined
    void refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [refresh])

  if (!isFinanzasAndroid()) return null

  const { steps, pendingCount } = buildReliabilitySteps(state || {}, confirmed)

  const runStep = async (id) => {
    setError('')
    setBusyStep(id)
    try {
      if (id === 'notificaciones') await openNotificationAccessSettings()
      if (id === 'bateria') await requestUnrestrictedBattery()
      if (id === 'autoinicio') {
        await openAutostartSettings()
        setAutostartOpened(true)
      }
    } catch (stepError) {
      setError(stepError?.message || 'No se pudieron abrir los ajustes.')
    } finally {
      setBusyStep('')
    }
  }

  const toggleConfirmed = (value) => {
    writeConfirmed(value)
    setConfirmed(value)
  }

  return (
    <section
      aria-labelledby="deteccion-activa-titulo"
      className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-500/15 text-emerald-300">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3
            id="deteccion-activa-titulo"
            className="text-sm font-semibold text-slate-100"
          >
            Detección siempre activa
          </h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-400">
            {state === null
              ? 'Comprobando…'
              : pendingCount === 0
                ? 'Todo listo: los avisos del banco llegarán aunque cierres Finanzas.'
                : `Te ${pendingCount === 1 ? 'falta 1 paso' : `faltan ${pendingCount} pasos`} para detectar movimientos con la app cerrada.`}
          </p>
        </div>
      </div>

      <ul className="mt-3 space-y-2">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex min-h-14 items-center gap-3 rounded-xl border border-white/[0.06] bg-slate-950/40 px-3 py-2.5"
          >
            {step.done ? (
              <CheckCircle2
                className="h-5 w-5 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="h-5 w-5 shrink-0 text-amber-400"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm text-slate-100">{step.title}</p>
              <p className="mt-0.5 text-xs leading-4 text-slate-400">
                {step.done ? step.doneText : step.pendingText}
              </p>
            </div>
            {step.verifiable && !step.done && (
              <button
                type="button"
                onClick={() => runStep(step.id)}
                disabled={busyStep !== ''}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] bg-emerald-500 px-3.5 text-[13px] font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
              >
                {busyStep === step.id && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                {step.action}
              </button>
            )}
            {!step.verifiable && (
              <button
                type="button"
                onClick={() => runStep(step.id)}
                disabled={busyStep !== ''}
                aria-label="Abrir los ajustes de inicio automático"
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] border border-white/10 px-3.5 text-[13px] font-semibold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {busyStep === step.id && (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                {step.action}
              </button>
            )}
          </li>
        ))}
      </ul>

      {!confirmed && (
        <button
          type="button"
          onClick={() => toggleConfirmed(true)}
          className="mt-2 min-h-11 rounded-[10px] px-2 text-[13px] font-semibold text-emerald-300 hover:bg-emerald-500/10"
        >
          {autostartOpened
            ? 'Ya lo activé'
            : 'Ya tengo el inicio automático activado'}
        </button>
      )}
      {confirmed && (
        <button
          type="button"
          onClick={() => toggleConfirmed(false)}
          className="mt-2 min-h-11 rounded-[10px] px-2 text-xs font-medium text-slate-400 hover:bg-slate-800"
        >
          Desmarcar inicio automático
        </button>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs leading-5 text-rose-300">
          {error}
        </p>
      )}
      <p className="mt-2 text-xs leading-5 text-slate-500">
        Android no deja comprobar el inicio automático. Cada marca lo llama de
        una forma («Autoinicio», «Inicio automático», «Actividad en segundo
        plano»).
      </p>
    </section>
  )
}
