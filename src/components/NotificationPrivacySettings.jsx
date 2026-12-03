import { useEffect, useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import {
  getNotificationRedactionSettings,
  isFinanzasAndroid,
  setNotificationRedactionSettings,
} from '@/lib/native-captures'

export default function NotificationPrivacySettings() {
  const isNative = isFinanzasAndroid()
  const [redactPeople, setRedactPeople] = useState(true)
  const [loading, setLoading] = useState(isNative)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    if (!isNative) return () => { active = false }
    getNotificationRedactionSettings()
      .then((settings) => {
        if (active) setRedactPeople(settings.redactPeople !== false)
      })
      .catch(() => {
        if (active) setError('No se pudo verificar el ajuste. Se mantiene la protección predeterminada.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [isNative])

  async function handleChange(nextValue) {
    if (!isNative || loading || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await setNotificationRedactionSettings(nextValue)
      setRedactPeople(result.redactPeople === true)
      setNotice(nextValue
        ? 'Los nombres claramente identificados se ocultarán antes de guardar o sincronizar avisos nuevos.'
        : 'Se conservarán los nombres claros de Bizum/transferencias; los demás datos sensibles seguirán ocultándose.')
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo guardar el ajuste.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="notification-privacy-heading" className="overflow-hidden rounded-[20px] border border-slate-800/90 bg-slate-900/55 shadow-[0_8px_30px_-20px_rgba(0,0,0,0.65)]">
      <header className="flex items-start gap-3.5 border-b border-slate-800/70 px-4 py-5 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-300">
          <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <div>
          <h2 id="notification-privacy-heading" className="text-sm font-semibold text-slate-100">Privacidad de avisos bancarios</h2>
          <p className="mt-1 text-[11px] leading-5 text-slate-400">
            Antes de guardar una captura, Finanzas oculta IBAN, números de tarjeta, teléfonos, correos, secuencias largas y líneas de saldo.
          </p>
        </div>
      </header>
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-100">Ocultar nombres de personas en Bizum y transferencias</p>
          <p className="mt-1 text-[11px] leading-5 text-slate-400">
            Activado por defecto. Solo sustituye nombres cuando el aviso tiene un patrón claro y conserva expresiones como «te ha enviado» o «has enviado» para no perder la dirección del dinero.
          </p>
          {!isNative && <p className="mt-1 text-[10px] text-slate-500">Este ajuste se configura desde la APK Android.</p>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={redactPeople}
          aria-label="Ocultar nombres de personas en Bizum y transferencias"
          onClick={() => handleChange(!redactPeople)}
          disabled={!isNative || loading || saving}
          className={'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ' +
            (redactPeople ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-slate-700 bg-slate-950/40 text-slate-300')}
        >
          {saving || loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {redactPeople ? 'Activado' : 'Desactivado'}
        </button>
      </div>
      {notice && <p role="status" className="px-4 pb-4 text-[11px] text-emerald-200 sm:px-5">{notice}</p>}
      {error && <p role="alert" className="px-4 pb-4 text-[11px] text-rose-200 sm:px-5">{error}</p>}
    </section>
  )
}
