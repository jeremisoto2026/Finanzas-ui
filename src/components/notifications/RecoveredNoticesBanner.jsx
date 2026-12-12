import { useCallback, useEffect, useState } from 'react'
import { History } from 'lucide-react'
import BackgroundDetectionChecklist from '@/components/BackgroundDetectionChecklist'
import {
  clearRecoveredNotices,
  getBackgroundReliability,
  isFinanzasAndroid,
  listenForCaptureChanges,
} from '@/lib/native-captures'
import { recoveredNoticesText } from '@/lib/background-reliability'

// Aparece solo cuando, al volver a conectar la lectura de avisos, Finanzas
// encontró movimientos que llegaron mientras el teléfono la tenía cerrada.
export default function RecoveredNoticesBanner() {
  const [count, setCount] = useState(0)
  const [showHelp, setShowHelp] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const state = await getBackgroundReliability()
      setCount(Number(state.recoveredCount) || 0)
    } catch {
      setCount(0)
    }
  }, [])

  useEffect(() => {
    if (!isFinanzasAndroid()) return undefined
    void refresh()
    const onRefresh = () => void refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('finanzas:attention-refresh', onRefresh)
    document.addEventListener('visibilitychange', onVisible)
    let listener = null
    let active = true
    listenForCaptureChanges(onRefresh)
      .then((handle) => {
        if (active) listener = handle
        else void handle.remove()
      })
      .catch(() => {})
    return () => {
      active = false
      window.removeEventListener('finanzas:attention-refresh', onRefresh)
      document.removeEventListener('visibilitychange', onVisible)
      if (listener) void listener.remove()
    }
  }, [refresh])

  if (count <= 0) return null

  const dismiss = async () => {
    setCount(0)
    setShowHelp(false)
    try {
      await clearRecoveredNotices()
    } catch {
      // Si falla, volverá a mostrarse en la próxima apertura.
    }
  }

  return (
    <div className="space-y-3">
      <div
        role="status"
        className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] p-4"
      >
        <div className="flex items-start gap-3">
          <History
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-300"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-100">
              {recoveredNoticesText(count)}
            </p>
            <p className="mt-1 text-xs leading-5 text-amber-100/80">
              Llegaron mientras el teléfono tenía Finanzas cerrada y los
              encontramos al volver a abrirla. Están en la lista para que los
              revises.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowHelp((value) => !value)}
            aria-expanded={showHelp}
            className="min-h-11 rounded-[10px] bg-amber-400 px-4 text-[13px] font-semibold text-slate-950 transition-colors hover:bg-amber-300"
          >
            {showHelp ? 'Ocultar pasos' : 'Cómo evitarlo'}
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="min-h-11 rounded-[10px] border border-amber-200/20 px-4 text-[13px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/10"
          >
            Entendido
          </button>
        </div>
      </div>
      {showHelp && <BackgroundDetectionChecklist />}
    </div>
  )
}
