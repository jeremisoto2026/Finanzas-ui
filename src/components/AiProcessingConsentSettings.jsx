import { useEffect, useState } from 'react'
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import {
  getNativeNotificationPrivacySettings,
  isFinanzasAndroid,
  setNativeAiProcessingConsent,
  setNativeRedactTransferNames,
} from '@/lib/native-captures'

export default function AiProcessingConsentSettings() {
  const [userId, setUserId] = useState(null)
  const [consent, setConsent] = useState(false)
  const [consentAt, setConsentAt] = useState(null)
  const [redactTransferNames, setRedactTransferNamesState] = useState(true)
  const [privacySaving, setPrivacySaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true

    async function loadConsent() {
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser()
        if (authError || !authData?.user)
          throw new Error('Inicia sesión para consultar este ajuste.')

        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('ai_processing_consent, ai_processing_consent_at')
          .eq('id', authData.user.id)
          .maybeSingle()

        if (profileError) throw profileError
        if (!data)
          throw new Error('No se encontró tu perfil. Vuelve a iniciar sesión.')

        if (active) {
          setUserId(authData.user.id)
          setConsent(data.ai_processing_consent === true)
          setConsentAt(data.ai_processing_consent_at || null)
          await setNativeAiProcessingConsent(
            data.ai_processing_consent === true,
          )
          const privacySettings = await getNativeNotificationPrivacySettings()
          setRedactTransferNamesState(
            privacySettings?.redactTransferNames !== false,
          )
        }
      } catch (loadError) {
        if (active)
          setError(
            loadError?.message || 'No se pudo leer el consentimiento de IA.',
          )
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadConsent()
    return () => {
      active = false
    }
  }, [])

  async function saveNameRedaction(nextValue) {
    if (privacySaving) return
    setPrivacySaving(true)
    setError('')
    setMessage('')
    try {
      await setNativeRedactTransferNames(nextValue)
      setRedactTransferNamesState(nextValue)
      setMessage(
        nextValue
          ? 'Los nombres detectados en Bizum y transferencias se anonimizarán antes de guardar o enviar el texto.'
          : 'Has desactivado la anonimización de nombres. Los demás identificadores sensibles seguirán redactándose.',
      )
    } catch (saveError) {
      setError(
        saveError?.message ||
          'No se pudo guardar la preferencia de anonimización.',
      )
    } finally {
      setPrivacySaving(false)
    }
  }

  async function saveConsent(nextValue) {
    if (!userId || saving || loading) return
    setSaving(true)
    setError('')
    setMessage('')

    const grantedAt = nextValue ? new Date().toISOString() : null
    try {
      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({
          ai_processing_consent: nextValue,
          ai_processing_consent_at: grantedAt,
        })
        .eq('id', userId)
        .select('ai_processing_consent, ai_processing_consent_at')
        .single()

      if (updateError) throw updateError
      await setNativeAiProcessingConsent(data.ai_processing_consent === true)
      setConsent(data.ai_processing_consent === true)
      setConsentAt(data.ai_processing_consent_at || null)
      setMessage(
        nextValue
          ? 'Has autorizado el procesamiento externo con IA. Puedes retirarlo cuando quieras.'
          : 'Has retirado el consentimiento. La IA externa dejará de recibir nuevos textos.',
      )
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo guardar el consentimiento.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-labelledby="ai-consent-heading"
      className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 "
    >
      <header className="flex items-start gap-3.5 border-b border-white/[0.06] px-4 py-5 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-400/[0.08] text-violet-300">
          <BrainCircuit className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="ai-consent-heading"
            className="text-sm font-semibold text-slate-100"
          >
            Privacidad y uso de inteligencia artificial
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Controlas si Finanzas puede enviar contenido financiero a un
            proveedor externo de IA para clasificarlo.
          </p>
        </div>
      </header>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div className="rounded-xl border border-white/10 bg-slate-950/45 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            Qué se puede enviar cuando autorizas
          </div>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-5 text-slate-400">
            <li>
              En la captura bancaria: el texto de la notificación después de
              redactar identificadores de cuenta y tarjeta, teléfonos, correos,
              saldos y nombres detectados en transferencias, junto con los
              nombres de tus categorías, para identificar si es ingreso o gasto
              y sugerir una categoría.
            </li>
            <li>
              En el dictado de gastos e ingresos: solo cuando el móvil no
              entiende la frase, esa frase (hasta 400 caracteres), la fecha de
              hoy y los nombres de tus categorías y cuentas. Como mucho 40 veces
              al día.
            </li>
            <li>
              En el Laboratorio IA: la descripción que escribas (hasta 180
              caracteres) y los nombres de tus categorías.
            </li>
            <li>
              El destinatario es el proveedor configurado para el entorno:
              Cloudflare Workers AI o Gemini.
            </li>
          </ul>
          <p className="mt-3 text-xs leading-5 text-slate-400">
            La IA solo propone una clasificación. Los movimientos bancarios
            siguen pendientes de tu confirmación y no se contabilizan
            automáticamente.
          </p>
        </div>

        {/* La anonimización se aplica en el móvil al leer el aviso: solo tiene sentido en la APK. */}
        {isFinanzasAndroid() && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-100">
                Anonimizar nombres en Bizum y transferencias
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                Activado por defecto. Los verbos que indican si el dinero entra
                o sale se conservan.
              </p>
            </div>
            <label className="inline-flex shrink-0 items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={redactTransferNames}
                disabled={loading || privacySaving}
                onChange={(event) => saveNameRedaction(event.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-violet-500 focus:ring-violet-500"
              />
              {redactTransferNames ? 'Activado' : 'Desactivado'}
            </label>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-white/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-100">
              Consentimiento para procesamiento externo
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              {loading
                ? 'Comprobando tu preferencia…'
                : consent
                  ? 'Activado: la clasificación puede utilizar el proveedor de IA configurado.'
                  : 'Desactivado: se usan las reglas y los clasificadores deterministas, sin llamar a proveedores de IA.'}
            </p>
            {consent && consentAt && (
              <p className="mt-1 text-xs text-slate-400">
                Autorizado el {new Date(consentAt).toLocaleString('es-ES')}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {consent ? (
              <button
                type="button"
                onClick={() => saveConsent(false)}
                disabled={loading || saving || Boolean(error)}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-400/30 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Desactivar IA externa
              </button>
            ) : (
              <button
                type="button"
                onClick={() => saveConsent(true)}
                disabled={loading || saving || Boolean(error)}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Dar consentimiento
              </button>
            )}
          </div>
        </div>

        {message && (
          <p
            role="status"
            className="flex items-start gap-2 text-xs leading-5 text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            {message}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 text-xs leading-5 text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}
        <p className="text-xs leading-5 text-slate-400">
          La preferencia empieza desactivada. Retirar el consentimiento impide
          nuevos envíos a IA; no elimina datos que ya hubieran sido procesados
          por un proveedor.
        </p>
      </div>
    </section>
  )
}
