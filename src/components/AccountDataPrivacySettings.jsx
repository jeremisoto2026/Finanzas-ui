import { useState } from 'react'
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { clearDeviceStateAfterSignOut } from '@/lib/sign-out-cleanup'
import { downloadAccountExport } from '@/lib/account-export-download'
import { fetchAllSupabaseRows } from '@/lib/supabase-pagination'
import {
  ACCOUNT_EXPORT_TABLES,
  buildAccountExportCsv,
  buildAccountExportPayload,
} from '@/lib/account-data-export'

function exportFileName(extension) {
  return `finanzas-exportacion-${new Date().toISOString().slice(0, 10)}.${extension}`
}

export default function AccountDataPrivacySettings() {
  const [exporting, setExporting] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showDelete, setShowDelete] = useState(false)
  const [email, setEmail] = useState('')
  const [phrase, setPhrase] = useState('')

  async function exportAccountData(format) {
    if (exporting) return
    setExporting(format)
    setError('')
    setMessage('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user)
        throw new Error('Inicia sesión para exportar tus datos.')
      const user = authData.user
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select(
          'id, display_name, currency_code, created_at, ai_processing_consent, ai_processing_consent_at',
        )
        .eq('id', user.id)
        .maybeSingle()
      if (profileError) throw profileError

      const records = {}
      for (const table of ACCOUNT_EXPORT_TABLES) {
        try {
          records[table] = await fetchAllSupabaseRows(() =>
            supabase
              .from(table)
              .select('*')
              .eq('user_id', user.id)
              .order(table === 'notification_preferences' ? 'user_id' : 'id', {
                ascending: true,
              }),
          )
        } catch {
          throw new Error(
            `No se pudo exportar ${table}. No se ha generado un archivo parcial.`,
          )
        }
      }

      const payload = buildAccountExportPayload({
        user,
        profile,
        data: records,
      })
      if (format === 'csv') {
        const result = await downloadAccountExport(
          buildAccountExportCsv(payload),
          exportFileName('csv'),
          'text/csv;charset=utf-8',
        )
        setMessage(
          result.native
            ? result.notificationShown
              ? `CSV guardado en Descargas/Finanzas: ${result.fileName}`
              : `CSV guardado en Descargas/Finanzas, pero Android no pudo mostrar el aviso. Revisa las notificaciones de Finanzas.`
            : `Descarga del CSV iniciada: ${result.fileName}`,
        )
      } else {
        const result = await downloadAccountExport(
          JSON.stringify(payload, null, 2),
          exportFileName('json'),
          'application/json;charset=utf-8',
        )
        setMessage(
          result.native
            ? result.notificationShown
              ? `JSON guardado en Descargas/Finanzas: ${result.fileName}`
              : `JSON guardado en Descargas/Finanzas, pero Android no pudo mostrar el aviso. Revisa las notificaciones de Finanzas.`
            : `Descarga del JSON iniciada: ${result.fileName}`,
        )
      }
    } catch (exportError) {
      setError(
        exportError?.message ||
          'No se pudo exportar la cuenta. Inténtalo de nuevo.',
      )
    } finally {
      setExporting('')
    }
  }

  async function deleteAccount() {
    if (deleting || phrase !== 'ELIMINAR MI CUENTA' || !email.trim()) return
    setDeleting(true)
    setError('')
    setMessage('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      if (
        email.trim().toLocaleLowerCase('es') !==
        String(authData.user.email || '').toLocaleLowerCase('es')
      ) {
        throw new Error(
          'El correo no coincide con el de la cuenta autenticada.',
        )
      }
      const { data, error: functionError } = await supabase.functions.invoke(
        'delete-account',
        {
          body: { confirmationPhrase: phrase, confirmationEmail: email.trim() },
        },
      )
      if (functionError) {
        let detail = functionError.context?.body?.error
        if (!detail && typeof functionError.context?.json === 'function') {
          const responseBody = await functionError.context
            .json()
            .catch(() => null)
          detail = responseBody?.error
        }
        throw new Error(
          detail || functionError.message || 'No se pudo eliminar la cuenta.',
        )
      }
      if (!data?.success)
        throw new Error(
          data?.error || 'No se pudo confirmar la eliminación de la cuenta.',
        )
      await supabase.auth.signOut({ scope: 'local' })
      await clearDeviceStateAfterSignOut({ wipeCaptures: true })
      window.location.assign('/login')
    } catch (deleteError) {
      setError(
        deleteError?.message ||
          'No se pudo eliminar la cuenta. No cierres la pantalla e inténtalo de nuevo.',
      )
      setDeleting(false)
    }
  }

  return (
    <section
      aria-labelledby="account-data-heading"
      className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 "
    >
      <header className="flex items-start gap-3.5 border-b border-white/[0.06] px-4 py-5 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-300">
          <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="account-data-heading"
            className="text-sm font-semibold text-slate-100"
          >
            Privacidad y datos
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Descarga una copia de tu información o solicita la eliminación
            permanente de tu cuenta.
          </p>
          <a
            href="/privacidad.html"
            className="-ml-1 mt-1 inline-flex min-h-11 items-center px-1 text-xs font-semibold text-emerald-300 underline-offset-4 hover:underline"
          >
            Leer la política de privacidad
          </a>
        </div>
      </header>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-3 rounded-xl border border-white/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-100">
              Exportar mis datos
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Descarga tus cuentas, movimientos, presupuestos, deudas, reservas,
              pagos y preferencias en JSON o CSV UTF-8.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportAccountData('json')}
              disabled={Boolean(exporting) || deleting}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-400/30 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-400/10 disabled:opacity-50"
            >
              {exporting === 'json' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Descargar JSON
            </button>
            <button
              type="button"
              onClick={() => exportAccountData('csv')}
              disabled={Boolean(exporting) || deleting}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700/40 disabled:opacity-50"
            >
              {exporting === 'csv' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              Descargar CSV
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.035] p-3.5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-rose-100">
                Eliminar mi cuenta permanentemente
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                Se eliminarán tu perfil y los datos asociados a esta cuenta. La
                acción no se puede deshacer. Las copias de seguridad del
                proveedor pueden conservarse durante sus plazos técnicos.
                Descarga antes una copia si deseas conservarla.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowDelete(true)
                  setError('')
                  setEmail('')
                  setPhrase('')
                }}
                disabled={Boolean(exporting) || deleting}
                className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-400/30 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-400/10 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Continuar con la eliminación
              </button>
            </div>
          </div>
        </div>

        {showDelete && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            className="space-y-3 rounded-xl border border-rose-400/30 bg-slate-950/80 p-4"
          >
            <h3
              id="delete-account-title"
              className="text-sm font-semibold text-rose-100"
            >
              Confirmación definitiva
            </h3>
            <p className="text-xs leading-5 text-slate-300">
              Por seguridad, vuelve a iniciar sesión si tu sesión tiene más de
              15 minutos. Para continuar, escribe el correo exacto de tu cuenta
              y la frase indicada.
            </p>
            <label className="block space-y-1.5 text-xs text-slate-300">
              Correo de la cuenta
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-10 w-full rounded-lg border border-white/10 bg-slate-900 px-3 text-sm text-slate-100 outline-none focus:border-rose-400"
                placeholder="tu correo"
              />
            </label>
            <label className="block space-y-1.5 text-xs text-slate-300">
              Escribe exactamente:{' '}
              <strong className="text-rose-200">ELIMINAR MI CUENTA</strong>
              <input
                value={phrase}
                onChange={(event) => setPhrase(event.target.value)}
                className="min-h-10 w-full rounded-lg border border-white/10 bg-slate-900 px-3 text-sm text-slate-100 outline-none focus:border-rose-400"
                placeholder="ELIMINAR MI CUENTA"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowDelete(false)}
                disabled={deleting}
                className="min-h-10 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={deleteAccount}
                disabled={
                  deleting || phrase !== 'ELIMINAR MI CUENTA' || !email.trim()
                }
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Confirmar eliminación definitiva
              </button>
            </div>
          </div>
        )}

        {message && (
          <p role="status" className="text-xs leading-5 text-emerald-200">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs leading-5 text-rose-200">
            {error}
          </p>
        )}
        <p className="text-xs leading-5 text-slate-400">
          La exportación excluye credenciales y tokens técnicos. La eliminación
          se procesa en el servidor tras verificar la sesión y las dos
          confirmaciones.
        </p>
      </div>
    </section>
  )
}
