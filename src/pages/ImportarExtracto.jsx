import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileUp, Loader2 } from 'lucide-react'
import { apiFetch, getGastos, getIngresos } from '@/lib/api'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import {
  importIdempotencyKey,
  markLikelyDuplicates,
  readBankStatement,
} from '@/lib/csv-import'
import { guessExpenseCategory } from '@/lib/quick-entry-parser'
import { foldText } from '@/lib/text-normalize'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { uniqueCategoryNames } from '@/lib/category-utils'

const MAX_CSV_BYTES = 2 * 1024 * 1024
const MAX_PDF_BYTES = 15 * 1024 * 1024

const isPdfFile = (file) =>
  file.type === 'application/pdf' || /.pdf$/i.test(file.name || '')
// El servidor admite 60 escrituras por minuto; dejamos margen.
const SLOW_IMPORT_THRESHOLD = 50
const SLOW_IMPORT_DELAY_MS = 1100

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const shortDate = (value) =>
  new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))

/** Los bancos españoles a menudo exportan en Windows-1252 en vez de UTF-8. */
async function readFileText(file) {
  const buffer = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

async function loadCategories(path) {
  try {
    const response = await apiFetch(path, { cache: 'no-store' })
    if (!response.ok) return []
    const data = await response.json()
    // Solo nombres: nunca mostrar otros objetos como opción del desplegable.
    return Array.isArray(data)
      ? uniqueCategoryNames(data.filter((item) => typeof item === 'string'))
      : []
  } catch {
    return []
  }
}

function defaultCategory(row, expenseCategories, incomeCategories) {
  if (row.tipo === 'gasto')
    return (
      guessExpenseCategory(row.concepto, expenseCategories) || 'Otros gastos'
    )
  const text = foldText(row.concepto)
  if (/\b(nomina|salario)\b/.test(text) && incomeCategories.includes('Nómina'))
    return 'Nómina'
  if (
    /\b(devolucion|reembolso)\b/.test(text) &&
    incomeCategories.includes('Reembolsos y devoluciones')
  )
    return 'Reembolsos y devoluciones'
  return 'Otros ingresos'
}

export default function ImportarExtracto() {
  const confirm = useConfirmationDialog()
  const queryClient = useQueryClient()
  const fileInputRef = useRef(null)
  const [accounts, setAccounts] = useState([])
  const [accountId, setAccountId] = useState('')
  const [expenseCategories, setExpenseCategories] = useState([])
  const [incomeCategories, setIncomeCategories] = useState([])
  const [fileName, setFileName] = useState('')
  const [statement, setStatement] = useState(null)
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(null)
  const [summary, setSummary] = useState(null)
  const [reading, setReading] = useState(false)

  const expensesQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const incomesQuery = useQuery({
    queryKey: transactionQueryKeys.incomes,
    queryFn: ({ signal }) => getIngresos({ signal }),
  })
  const existingRef = useRef({
    expenses: EMPTY_MOVEMENTS,
    incomes: EMPTY_MOVEMENTS,
  })
  existingRef.current = {
    expenses: Array.isArray(expensesQuery.data)
      ? expensesQuery.data
      : EMPTY_MOVEMENTS,
    incomes: Array.isArray(incomesQuery.data)
      ? incomesQuery.data
      : EMPTY_MOVEMENTS,
  }
  const existingLoaded = expensesQuery.isSuccess && incomesQuery.isSuccess

  useEffect(() => {
    let active = true
    apiFetch('/api/cuentas', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => {
        if (!active) return
        const usable = (Array.isArray(data) ? data : []).filter(
          (account) => account.isActive !== false,
        )
        setAccounts(usable)
        if (usable.length === 1) setAccountId(String(usable[0].id))
      })
      .catch(() => active && setError('No se pudieron cargar tus cuentas.'))
    loadCategories('/api/gastos?resource=categories').then(
      (data) => active && setExpenseCategories(data),
    )
    loadCategories('/api/ingresos?resource=categories').then(
      (data) => active && setIncomeCategories(data),
    )
    return () => {
      active = false
    }
  }, [])

  const account = accounts.find((item) => String(item.id) === accountId)
  const accountCurrency = account?.currencyCode || 'EUR'

  // Recalcula duplicados y categorías al cambiar de cuenta o de archivo (no en
  // cada recarga de datos, para no perder lo que el usuario ya ha marcado).
  useEffect(() => {
    if (!statement?.ok) {
      setRows([])
      return
    }
    const marked = markLikelyDuplicates(statement.rows, {
      ...existingRef.current,
      accountId,
    })
    setRows(
      marked.map((row) => {
        const otherCurrency =
          Boolean(row.moneda) && row.moneda !== accountCurrency
        return {
          ...row,
          otherCurrency,
          categoria: defaultCategory(row, expenseCategories, incomeCategories),
          selected: !row.posibleDuplicado && !otherCurrency,
        }
      }),
    )
  }, [
    statement,
    accountId,
    accountCurrency,
    existingLoaded,
    expenseCategories,
    incomeCategories,
  ])

  const selectedRows = rows.filter((row) => row.selected)
  const totals = useMemo(() => {
    const count = (tipo) => rows.filter((row) => row.tipo === tipo).length
    return {
      gastos: count('gasto'),
      ingresos: count('ingreso'),
      duplicados: rows.filter((row) => row.posibleDuplicado).length,
    }
  }, [rows])
  const importing = Boolean(progress)

  const handleFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    setSummary(null)
    setError('')
    if (!file) return
    const pdf = isPdfFile(file)
    if (file.size > (pdf ? MAX_PDF_BYTES : MAX_CSV_BYTES)) {
      setError(
        pdf
          ? 'El PDF es demasiado grande (máximo 15 MB).'
          : 'El archivo es demasiado grande (máximo 2 MB).',
      )
      return
    }
    setReading(true)
    try {
      let result
      if (pdf) {
        const { readPdfStatement } = await import('@/lib/pdf-statement-reader')
        result = await readPdfStatement(await file.arrayBuffer())
      } else {
        result = readBankStatement(await readFileText(file))
      }
      setFileName(file.name)
      if (!result.ok) {
        setStatement(null)
        setError(result.error)
        return
      }
      if (!result.rows.length) {
        setStatement(null)
        setError('El archivo no tiene movimientos que podamos importar.')
        return
      }
      setStatement(result)
    } catch (readError) {
      console.error('No se pudo leer el extracto:', readError?.name || 'Error')
      setStatement(null)
      setError('No se pudo leer el archivo. Comprueba que es un PDF o un CSV.')
    } finally {
      setReading(false)
    }
  }

  const switchType = (row) => {
    const tipo = row.tipo === 'gasto' ? 'ingreso' : 'gasto'
    updateRow(row.fingerprint, {
      tipo,
      tipoRevisado: true,
      categoria: defaultCategory(
        { ...row, tipo },
        expenseCategories,
        incomeCategories,
      ),
    })
  }

  const updateRow = (fingerprint, patch) =>
    setRows((current) =>
      current.map((row) =>
        row.fingerprint === fingerprint ? { ...row, ...patch } : row,
      ),
    )

  const setAll = (selected) =>
    setRows((current) =>
      current.map((row) => ({
        ...row,
        selected: selected && !row.otherCurrency,
      })),
    )

  const postRow = async (row) => {
    const path = row.tipo === 'gasto' ? '/api/gastos' : '/api/ingresos'
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await apiFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concepto: row.concepto,
          monto: row.monto,
          fecha: row.fecha,
          categoria: row.categoria,
          cuentaId: accountId,
          metodo: statement?.format === 'pdf' ? 'Extracto PDF' : 'Extracto CSV',
          idempotencyKey: importIdempotencyKey(row, accountId),
        }),
      })
      if (response.status === 201) return 'created'
      // Misma clave: ya se importó antes (en Android el servidor responde 200).
      if (response.status === 200 || response.status === 409) return 'existing'
      if (response.status === 429 && attempt < 2) {
        await wait(20000)
        continue
      }
      const data = await response.json().catch(() => ({}))
      throw new Error(data.error || 'No se pudo guardar el movimiento.')
    }
    throw new Error(
      'Has alcanzado el límite de operaciones. Inténtalo más tarde.',
    )
  }

  const startImport = async () => {
    if (!account || !selectedRows.length) return
    const gastos = selectedRows.filter((row) => row.tipo === 'gasto').length
    const ingresos = selectedRows.length - gastos
    const approved = await confirm({
      title: `¿Importar ${selectedRows.length} movimientos?`,
      description: `Se añadirán ${gastos} gastos y ${ingresos} ingresos a «${account.name}» y cambiará su saldo. Si vuelves a importar el mismo archivo en esta cuenta, no se duplicarán.`,
      confirmLabel: 'Importar',
    })
    if (!approved) return

    const slow = selectedRows.length > SLOW_IMPORT_THRESHOLD
    const result = { created: 0, existing: 0, failed: [] }
    setSummary(null)
    for (let index = 0; index < selectedRows.length; index += 1) {
      const row = selectedRows[index]
      setProgress({ done: index, total: selectedRows.length })
      try {
        result[await postRow(row)] += 1
        updateRow(row.fingerprint, { selected: false, imported: true })
      } catch (importError) {
        result.failed.push({ row, message: importError.message })
        // Sin sesión o sin cupo no tiene sentido seguir con el resto.
        if (/límite|sesión/i.test(importError.message)) break
      }
      if (slow && index < selectedRows.length - 1)
        await wait(SLOW_IMPORT_DELAY_MS)
    }
    setProgress(null)
    setSummary(result)
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: transactionQueryKeys.expenses,
      }),
      queryClient.invalidateQueries({ queryKey: transactionQueryKeys.incomes }),
    ])
    window.dispatchEvent(new Event('finanzas:attention-refresh'))
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 pb-8">
      <p className="max-w-xl text-[13px] leading-6 text-slate-400">
        Descarga el extracto de tu banco en PDF o CSV y súbelo aquí. Revisa los
        movimientos antes de importarlos: no se guarda nada hasta que confirmes.
        El archivo se lee en tu dispositivo y no se envía a ningún servidor.
      </p>

      <div className="space-y-4 rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
        <label className="block text-sm font-medium text-slate-300">
          Cuenta del extracto
          <FinanceSelect
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            disabled={importing}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white"
          >
            <option value="">Selecciona una cuenta</option>
            {accounts.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {item.name} · {item.currencyCode || 'EUR'}
              </option>
            ))}
          </FinanceSelect>
        </label>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf,.csv,text/csv,text/plain"
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing || reading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 px-4 py-5 text-sm font-medium text-slate-200 transition hover:border-emerald-400/40 hover:bg-white/[0.02] disabled:opacity-50"
        >
          {reading ? (
            <Loader2
              className="h-5 w-5 animate-spin text-emerald-300"
              aria-hidden="true"
            />
          ) : (
            <FileUp className="h-5 w-5 text-emerald-300" aria-hidden="true" />
          )}
          {reading
            ? 'Leyendo el extracto…'
            : fileName
              ? `Cambiar archivo (${fileName})`
              : 'Elegir extracto (PDF o CSV)'}
        </button>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
        <p className="text-xs leading-5 text-slate-400">
          El PDF debe ser el extracto digital que descargas del banco. Los PDF
          escaneados o protegidos con contraseña no se pueden leer.
        </p>
      </div>

      {summary && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-100"
        >
          <p>
            Importados {summary.created}.
            {summary.existing
              ? ` ${summary.existing} ya estaban importados y no se han duplicado.`
              : ''}
          </p>
          {summary.failed.length > 0 && (
            <p className="mt-1 text-rose-200">
              {summary.failed.length} no se pudieron guardar:{' '}
              {summary.failed[0].message}
            </p>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <div className="rounded-2xl border border-white/[0.06] bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <p className="text-xs text-slate-400">
              {totals.gastos} gastos · {totals.ingresos} ingresos
              {totals.duplicados
                ? totals.duplicados === 1
                  ? ' · 1 posible duplicado sin marcar'
                  : ` · ${totals.duplicados} posibles duplicados sin marcar`
                : ''}
              {statement?.skipped
                ? statement.skipped === 1
                  ? ' · 1 fila ignorada'
                  : ` · ${statement.skipped} filas ignoradas`
                : ''}
              {statement?.dudosos
                ? ` · revisa el tipo de ${statement.dudosos === 1 ? '1 movimiento' : statement.dudosos + ' movimientos'}`
                : ''}
            </p>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setAll(true)}
                disabled={importing}
                className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-emerald-300 hover:text-emerald-200"
              >
                Marcar todo
              </button>
              <button
                type="button"
                onClick={() => setAll(false)}
                disabled={importing}
                className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-slate-400 hover:text-slate-200"
              >
                Desmarcar
              </button>
            </div>
          </div>
          <ul>
            {rows.map((row) => {
              const categories =
                row.tipo === 'gasto' ? expenseCategories : incomeCategories
              const options = categories.includes(row.categoria)
                ? categories
                : [row.categoria, ...categories]
              return (
                <li
                  key={row.fingerprint}
                  className={`flex items-start gap-3 border-t border-white/[0.06] px-4 py-3 ${row.imported ? 'opacity-50' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={row.selected}
                    disabled={importing || row.imported || row.otherCurrency}
                    onChange={(event) =>
                      updateRow(row.fingerprint, {
                        selected: event.target.checked,
                      })
                    }
                    aria-label={`Importar ${row.concepto}`}
                    className="mt-1 h-5 w-5 shrink-0 accent-emerald-400"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {row.concepto}
                      </p>
                      <p
                        className={`shrink-0 text-sm font-semibold tabular-nums ${row.tipo === 'gasto' ? 'text-slate-100' : 'text-emerald-400'}`}
                      >
                        {row.tipo === 'gasto' ? '−' : '+'}
                        {euro(row.monto)}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {shortDate(row.fecha)}
                      {row.imported && ' · Importado'}
                      {row.posibleDuplicado &&
                        !row.imported &&
                        ' · Ya parece registrado'}
                      {row.otherCurrency &&
                        ` · En ${row.moneda}, distinta de la cuenta`}
                    </p>
                    {!row.imported && (row.tipoDudoso || row.tipoRevisado) && (
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => switchType(row)}
                        className={`mt-1.5 inline-flex min-h-8 items-center rounded-lg px-2.5 text-xs font-medium ${row.tipoRevisado ? 'bg-slate-800 text-slate-300' : 'bg-amber-400/15 text-amber-200'}`}
                      >
                        {row.tipoRevisado
                          ? `Marcado como ${row.tipo}. Cambiar`
                          : `¿Es un ${row.tipo === 'gasto' ? 'ingreso' : 'gasto'}? Cambiar`}
                      </button>
                    )}
                    {!row.imported && !row.otherCurrency && (
                      <select
                        value={row.categoria}
                        disabled={importing}
                        onChange={(event) =>
                          updateRow(row.fingerprint, {
                            categoria: event.target.value,
                          })
                        }
                        aria-label={`Categoría de ${row.concepto}`}
                        className="mt-1.5 max-w-full rounded-lg border border-white/[0.08] bg-slate-950 px-2 py-1 text-xs text-slate-300"
                      >
                        {options.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <div className="sticky bottom-[calc(var(--finance-safe-area-bottom)+5.5rem)] lg:bottom-4">
          <button
            type="button"
            onClick={() => void startImport()}
            disabled={importing || !account || !selectedRows.length}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 shadow-lg shadow-black/40 transition hover:bg-emerald-300 disabled:bg-slate-700 disabled:text-slate-300"
          >
            {importing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Importando {progress.done + 1} de {progress.total}…
              </>
            ) : !account ? (
              'Elige la cuenta del extracto'
            ) : (
              `Importar ${selectedRows.length} movimientos`
            )}
          </button>
        </div>
      )}
    </section>
  )
}
