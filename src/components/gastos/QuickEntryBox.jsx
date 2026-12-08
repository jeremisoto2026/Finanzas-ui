import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { parseQuickEntry } from '@/lib/quick-entry-parser'

function todayInMadrid() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

const FIELD_LABELS = {
  monto: 'importe',
  concepto: 'concepto',
  fecha: 'fecha',
  cuentaId: 'cuenta',
  categoria: 'categoría',
}

/**
 * Escribe «15 € café ayer en Revolut» y rellena el formulario. La frase se
 * interpreta en el dispositivo; el gasto no se guarda hasta pulsar Guardar.
 */
export default function QuickEntryBox({ accounts, categories, onApply }) {
  const [text, setText] = useState('')
  const [message, setMessage] = useState(null)

  const apply = () => {
    const parsed = parseQuickEntry(text, {
      today: todayInMadrid(),
      accounts,
      categories,
    })
    const fields = {}
    if (parsed.monto) fields.monto = String(parsed.monto)
    if (parsed.concepto) fields.concepto = parsed.concepto
    if (parsed.fecha) fields.fecha = parsed.fecha
    if (parsed.cuentaId) fields.cuentaId = parsed.cuentaId
    if (parsed.categoria) fields.categoria = parsed.categoria
    const filled = Object.keys(fields)
    if (!fields.monto) {
      setMessage({
        tone: 'error',
        text: 'No encontramos el importe. Prueba con algo como «12,50 € comida hoy».',
      })
      return
    }
    onApply(fields)
    const missing = ['cuentaId', 'categoria'].filter((field) => !fields[field])
    setMessage({
      tone: 'ok',
      text:
        `Rellenado: ${filled.map((field) => FIELD_LABELS[field]).join(', ')}. Revisa antes de guardar.` +
        (missing.length
          ? ` Falta elegir ${missing.map((field) => FIELD_LABELS[field]).join(' y ')}.`
          : ''),
    })
  }

  return (
    <div className="mb-5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.04] p-3.5">
      <label
        htmlFor="quick-entry"
        className="flex items-center gap-1.5 text-sm font-medium text-slate-200"
      >
        <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
        Escríbelo en una frase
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
          placeholder="15 € café ayer en Revolut"
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
        <button
          type="button"
          onClick={apply}
          disabled={!text.trim()}
          className="shrink-0 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-40"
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
    </div>
  )
}
