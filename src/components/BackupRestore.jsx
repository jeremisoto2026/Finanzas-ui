import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArchiveRestore, Loader2, Upload } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { fetchAllSupabaseRows } from '@/lib/supabase-pagination'
import { transactionQueryKeys } from '@/lib/transaction-queries'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import {
  RESTORE_KEY_PREFIX,
  parseBackupFile,
  planBackupRestore,
} from '@/lib/backup-restore'

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))
const PACE_THRESHOLD = 50
const PACE_DELAY_MS = 1100

async function postJson(path, body) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await apiFetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json().catch(() => ({}))
    if (response.ok) return data
    if (response.status === 429 && attempt < 2) {
      await wait(20000)
      continue
    }
    throw new Error(data.error || 'No se pudo restaurar un elemento.')
  }
  throw new Error(
    'Has alcanzado el límite de operaciones. Inténtalo más tarde.',
  )
}

/** Restaura una copia JSON exportada desde «Tus datos». Solo añade lo que falta. */
export default function BackupRestore() {
  const confirm = useConfirmationDialog()
  const queryClient = useQueryClient()
  const fileRef = useRef(null)
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const readFile = async (file) => {
    if (!file) return
    setError('')
    setResult(null)
    setPlan(null)
    setBusy(true)
    try {
      if (file.size > 50 * 1024 * 1024)
        throw new Error('La copia es demasiado grande (más de 50 MB).')
      const payload = parseBackupFile(await file.text())
      const { data: auth } = await supabase.auth.getUser()
      if (!auth?.user)
        throw new Error('Inicia sesión para restaurar una copia.')
      const accountsResponse = await apiFetch('/api/cuentas', {
        cache: 'no-store',
      })
      if (!accountsResponse.ok)
        throw new Error('No se pudieron leer tus cuentas actuales.')
      const accounts = await accountsResponse.json()
      const transactions = await fetchAllSupabaseRows(() =>
        supabase
          .from('transactions')
          .select('id, idempotency_key')
          .eq('user_id', auth.user.id)
          .order('id', { ascending: true }),
      )
      setPlan(
        planBackupRestore({
          payload,
          existingAccounts: Array.isArray(accounts) ? accounts : [],
          existingTransactionIds: transactions.map((row) => row.id),
          existingRestoreKeys: transactions
            .map((row) => row.idempotency_key)
            .filter((key) => key?.startsWith(RESTORE_KEY_PREFIX)),
        }),
      )
    } catch (readError) {
      setError(readError.message || 'No se pudo leer la copia.')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const restore = async () => {
    if (!plan) return
    const approved = await confirm({
      title: '¿Restaurar esta copia?',
      description: `Se añadirán ${plan.accountsToCreate.length} cuentas, ${plan.expenses} gastos y ${plan.incomes} ingresos que no tienes ahora. No se borra ni se cambia nada de lo que ya tienes, pero los saldos de las cuentas afectadas cambiarán.`,
      confirmLabel: 'Restaurar',
    })
    if (!approved) return
    setBusy(true)
    setError('')
    const summary = { accounts: 0, movements: 0, failed: 0, stopped: '' }
    try {
      const targets = new Map()
      for (const [sourceId, target] of plan.accountTargets) {
        if (target.existingId) targets.set(sourceId, target.existingId)
      }
      for (const account of plan.accountsToCreate) {
        const created = await postJson('/api/cuentas', {
          name: account.name,
          institution: account.institution,
          accountType: account.accountType,
          currencyCode: account.currencyCode,
          openingBalance: account.openingBalance,
          ...(account.openingBalanceDate
            ? { openingBalanceDate: account.openingBalanceDate }
            : {}),
        })
        if (created?.id) targets.set(account.sourceId, created.id)
        summary.accounts += 1
      }
      const total = plan.movements.length
      const paced = total > PACE_THRESHOLD
      for (let index = 0; index < total; index += 1) {
        const movement = plan.movements[index]
        setProgress({ done: index, total })
        const cuentaId = targets.get(movement.sourceAccountId)
        if (!cuentaId) {
          summary.failed += 1
          continue
        }
        try {
          await postJson(
            movement.kind === 'expense' ? '/api/gastos' : '/api/ingresos',
            {
              concepto: movement.concepto,
              monto: movement.monto,
              fecha: movement.fecha,
              categoria: movement.categoria,
              cuentaId,
              metodo: 'Copia restaurada',
              idempotencyKey: movement.idempotencyKey,
            },
          )
          summary.movements += 1
        } catch (postError) {
          summary.failed += 1
          if (/límite|sesión/i.test(postError.message)) {
            summary.stopped = postError.message
            break
          }
        }
        if (paced && index < total - 1) await wait(PACE_DELAY_MS)
      }
    } catch (restoreError) {
      summary.stopped = restoreError.message || 'No se pudo restaurar la copia.'
    } finally {
      setProgress(null)
      setBusy(false)
      setPlan(null)
      setResult(summary)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: transactionQueryKeys.expenses,
        }),
        queryClient.invalidateQueries({
          queryKey: transactionQueryKeys.incomes,
        }),
      ])
      window.dispatchEvent(new Event('finanzas:attention-refresh'))
    }
  }

  return (
    <section
      aria-labelledby="backup-restore-heading"
      className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900"
    >
      <header className="flex items-start gap-3.5 border-b border-white/[0.06] px-4 py-5 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/20 bg-sky-400/[0.08] text-sky-300">
          <ArchiveRestore className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="backup-restore-heading"
            className="text-sm font-semibold text-slate-100"
          >
            Restaurar una copia
          </h2>
          <p className="mt-1 text-[11px] leading-5 text-slate-400">
            Usa el archivo JSON de «Exportar mis datos». Solo se añaden las
            cuentas, gastos e ingresos que falten; nunca se borra nada.
          </p>
        </div>
      </header>
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => readFile(event.target.files?.[0])}
        />
        {!plan && (
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {busy ? 'Leyendo la copia…' : 'Elegir archivo de copia'}
          </button>
        )}
        {plan && (
          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-slate-950/40 p-3.5">
            <p className="text-sm text-slate-200">
              {plan.exportedAt
                ? 'Copia del ' +
                  new Date(plan.exportedAt).toLocaleDateString('es-ES')
                : 'Copia de Finanzas'}
            </p>
            <ul className="space-y-1 text-xs text-slate-400">
              <li>
                Cuentas nuevas:{' '}
                <b className="text-slate-200">{plan.accountsToCreate.length}</b>
              </li>
              <li>
                Gastos por añadir:{' '}
                <b className="text-slate-200">{plan.expenses}</b> · Ingresos por
                añadir: <b className="text-slate-200">{plan.incomes}</b>
              </li>
              <li>
                Ya estaban: {plan.alreadyPresent} · No se restauran (traspasos o
                anulados): {plan.notRestorable}
              </li>
            </ul>
            {progress ? (
              <p className="flex items-center gap-2 text-xs text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Restaurando{' '}
                {progress.done} de {progress.total}…
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPlan(null)}
                  disabled={busy}
                  className="min-h-10 rounded-xl border border-white/10 px-4 text-sm text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={restore}
                  disabled={
                    busy ||
                    (plan.movements.length === 0 &&
                      plan.accountsToCreate.length === 0)
                  }
                  className="min-h-10 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50"
                >
                  {plan.movements.length === 0 &&
                  plan.accountsToCreate.length === 0
                    ? 'No falta nada'
                    : 'Restaurar'}
                </button>
              </div>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}
        {result && (
          <p role="status" className="text-xs leading-5 text-emerald-200">
            Restauradas {result.accounts} cuentas y {result.movements}{' '}
            movimientos.
            {result.failed > 0 && ` ${result.failed} no se pudieron añadir.`}
            {result.stopped &&
              ` Se detuvo: ${result.stopped} Puedes volver a elegir la misma copia más tarde para continuar sin duplicados.`}
          </p>
        )}
      </div>
    </section>
  )
}
