import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle, Mic, Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { normalizeSpokenAmounts, parseQuickEntries } from '@/lib/quick-entries'
import { interpretWithAi, mergeWithAi, needsAiHelp } from '@/lib/voice-ai'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { canDictate, dictate } from '@/lib/voice-input'
import { haptic } from '@/lib/feedback'

function todayInMadrid() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

const FIELD_LABELS = {
  monto: 'importe',
  concepto: 'concepto',
  fecha: 'fecha',
  cuentaId: 'cuenta',
  categoria: 'categoría',
  metodo: 'método de pago',
}

function formFields(parsed) {
  const fields = {}
  if (parsed.monto) fields.monto = String(parsed.monto)
  if (parsed.concepto) fields.concepto = parsed.concepto
  if (parsed.fecha) fields.fecha = parsed.fecha
  if (parsed.cuentaId) fields.cuentaId = parsed.cuentaId
  if (parsed.categoria) fields.categoria = parsed.categoria
  if (parsed.metodo) fields.metodo = parsed.metodo
  return fields
}

const COPY = {
  expense: {
    prompt: 'Di tus gastos',
    dictateLabel: 'Dictar gastos',
    placeholder: '15 € café ayer y 40 gasolina…',
    hint: 'Puedes decir varios: «ayer 15 en Mercadona y 3,50 de café».',
    example: '«12,50 € comida hoy»',
  },
  income: {
    prompt: 'Di tu ingreso',
    dictateLabel: 'Dictar ingreso',
    placeholder: '1.200 € nómina en BBVA…',
    hint: 'Por ejemplo: «ayer 50 € de propina en efectivo».',
    example: '«1.200 € nómina hoy»',
  },
}

/**
 * Escribe o dicta «15 € café ayer en Revolut» y rellena el formulario. Si la
 * frase trae varios gastos («… y 3,50 de café»), se pasan todos a
 * `onApplyMany` para revisarlos juntos. Con `kind="income"` sirve para el
 * formulario de ingresos: busca categorías de ingreso y rellena uno solo. La
 * frase se interpreta en el dispositivo; nada se guarda hasta pulsar Guardar.
 */
export default function QuickEntryBox({
  accounts,
  categories,
  onApply,
  onApplyMany,
  kind = 'expense',
}) {
  const copy = COPY[kind] || COPY.expense
  // Rojo en gastos y verde en ingresos, igual que el resto del formulario.
  const tone =
    kind === 'income'
      ? {
          box: 'border-emerald-400/15 bg-emerald-400/[0.04]',
          icon: 'text-emerald-300',
          focus: 'focus:border-emerald-500 focus:ring-emerald-500/20',
          micOn: 'border-emerald-400/60 bg-emerald-400/15 text-emerald-200',
          micOff: 'text-emerald-300 hover:border-emerald-500/60',
          button: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300',
        }
      : {
          box: 'border-rose-400/15 bg-rose-400/[0.04]',
          icon: 'text-rose-300',
          focus: 'focus:border-rose-400 focus:ring-rose-400/20',
          micOn: 'border-rose-400/60 bg-rose-400/15 text-rose-200',
          micOff: 'text-rose-300 hover:border-rose-400/60',
          button: 'bg-rose-500 text-white hover:bg-rose-400',
        }
  const [text, setText] = useState('')
  const [message, setMessage] = useState(null)
  const [listening, setListening] = useState(false)
  const listeningRef = useRef(false)
  const [thinking, setThinking] = useState(false)
  const voiceAvailable = canDictate()
  const { user } = useAuth()
  // La IA solo se usa si el usuario la aceptó en Ajustes (lo vuelve a comprobar
  // el servidor).
  const { data: aiConsent = false } = useQuery({
    queryKey: ['profile', 'ai-consent', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('ai_processing_consent')
        .eq('id', user.id)
        .maybeSingle()
      if (error) return false
      return data?.ai_processing_consent === true
    },
  })

  const apply = useCallback(
    async (input = text) => {
      const today = todayInMadrid()
      let entries = parseQuickEntries(input, {
        today,
        accounts,
        categories,
        kind,
      }).filter((entry) => entry.monto)
      let usedAi = false
      if (
        aiConsent &&
        needsAiHelp(entries, kind) &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        setThinking(true)
        setMessage(null)
        const ai = await interpretWithAi({
          text: normalizeSpokenAmounts(input),
          today,
          kind,
          categories,
          accounts,
        })
        setThinking(false)
        const merged = mergeWithAi(entries, ai.entries)
        usedAi = JSON.stringify(merged) !== JSON.stringify(entries)
        entries = merged
      }
      const aiNote = usedAi ? ' Con ayuda de la IA.' : ''
      if (!entries.length) {
        setMessage({
          tone: 'error',
          text: `No encontramos el importe. Prueba con algo como ${copy.example}.`,
        })
        return
      }
      if (entries.length > 1 && onApplyMany) {
        setMessage(usedAi ? { tone: 'ok', text: aiNote.trim() } : null)
        onApplyMany(entries.map(formFields))
        return
      }
      const fields = formFields(entries[0])
      onApply(fields)
      const filled = Object.keys(fields)
      // En ingresos la categoría ya viene elegida (Nómina): si la frase no
      // la aclara, se pide comprobarla en vez de decir que falta.
      const missing = (
        kind === 'income' ? ['cuentaId'] : ['cuentaId', 'categoria']
      ).filter((field) => !fields[field])
      const checkCategory = kind === 'income' && !fields.categoria
      setMessage({
        tone: 'ok',
        text:
          `Rellenado: ${filled.map((field) => FIELD_LABELS[field]).join(', ')}. Revisa antes de guardar.` +
          (missing.length
            ? ` Falta elegir ${missing.map((field) => FIELD_LABELS[field]).join(' y ')}.`
            : '') +
          (checkCategory ? ' Comprueba la categoría.' : '') +
          (entries.length > 1
            ? ` Había ${entries.length} importes: se ha usado el primero.`
            : '') +
          aiNote,
      })
    },
    [accounts, aiConsent, categories, copy, kind, onApply, onApplyMany, text],
  )

  const listen = useCallback(async () => {
    if (listeningRef.current) return
    listeningRef.current = true
    window.__finanzasStartVoiceEntry = false
    setListening(true)
    setMessage(null)
    void haptic('light')
    try {
      const spoken = await dictate({ prompt: copy.prompt })
      if (!spoken) throw new Error('No se oyó nada. Prueba otra vez.')
      setText(spoken)
      await apply(spoken)
    } catch (error) {
      if (error?.code !== 'CANCELLED') {
        setMessage({
          tone: 'error',
          text: error?.message || 'No se pudo dictar. Prueba otra vez.',
        })
      }
    } finally {
      listeningRef.current = false
      setListening(false)
    }
  }, [apply, copy])

  // El widget y el acceso «Dictar» abren el formulario de gasto y empiezan a
  // escuchar; el de ingresos no responde a ese atajo.
  useEffect(() => {
    if (!voiceAvailable || kind !== 'expense') return undefined
    const start = () => void listen()
    window.addEventListener('finanzas:start-voice-entry', start)
    if (window.__finanzasStartVoiceEntry) {
      window.__finanzasStartVoiceEntry = false
      start()
    }
    return () => window.removeEventListener('finanzas:start-voice-entry', start)
  }, [kind, listen, voiceAvailable])

  return (
    <div className={'mb-5 rounded-2xl border p-3.5 ' + tone.box}>
      <label
        htmlFor="quick-entry"
        className="flex items-center gap-1.5 text-sm font-medium text-slate-200"
      >
        <Sparkles className={'h-4 w-4 ' + tone.icon} aria-hidden="true" />
        {voiceAvailable ? 'Escríbelo o díctalo' : 'Escríbelo en una frase'}
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="quick-entry"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setMessage(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              apply()
            }
          }}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={copy.placeholder}
          className={
            'min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white outline-none transition focus:ring-2 ' +
            tone.focus
          }
        />
        {voiceAvailable && (
          <button
            type="button"
            onClick={listen}
            disabled={listening}
            aria-label={listening ? 'Escuchando…' : copy.dictateLabel}
            className={
              'finance-spring relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ' +
              (listening
                ? 'finance-mic-listening ' + tone.micOn
                : 'border-slate-700 bg-slate-950 ' + tone.micOff)
            }
          >
            {listening ? (
              <LoaderCircle
                className="h-5 w-5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Mic className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => apply()}
          disabled={!text.trim() || thinking}
          className={
            'shrink-0 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-40 ' +
            tone.button
          }
        >
          Rellenar
        </button>
      </div>
      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`mt-2 text-xs leading-5 ${message.tone === 'error' ? 'text-rose-300' : 'text-emerald-200/90'}`}
        >
          {message.text}
        </p>
      )}
      {thinking && (
        <p
          role="status"
          className="mt-2 flex items-center gap-1.5 text-xs leading-5 text-emerald-200/90"
        >
          <LoaderCircle
            className="h-3.5 w-3.5 animate-spin"
            aria-hidden="true"
          />
          Entendiendo la frase con IA…
        </p>
      )}
      {!message && !thinking && (
        <p className="mt-2 text-xs leading-5 text-slate-400">{copy.hint}</p>
      )}
    </div>
  )
}
