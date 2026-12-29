import { apiFetch } from '@/lib/api'
import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import {
  isFinanzasAndroid,
  getBankAppAuthorizationState,
  saveBankAppAuthorizations,
} from '@/lib/native-captures'
import { supabase } from '@/lib/supabase'
import {
  buildBankAccountProvisioningPlan,
  getBankAppDescriptor,
  provisionBankAppAccounts,
} from '@/lib/bank-account-provisioning'
import {
  formatAccountBalanceInput,
  parseAccountBalance,
} from '@/lib/account-balance-input'

export default function BankAppAuthorizationSetup({
  onComplete,
  compact = false,
}) {
  const isNative = isFinanzasAndroid()
  const [apps, setApps] = useState([])
  const [authorizedPackages, setAuthorizedPackages] = useState([])
  const [selectedPackages, setSelectedPackages] = useState([])
  const [setupAccounts, setSetupAccounts] = useState([])
  const [setupMappings, setSetupMappings] = useState([])
  const [balanceInputs, setBalanceInputs] = useState({})
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    if (!isNative) {
      setLoading(false)
      return () => {
        active = false
      }
    }

    const loadSetup = async () => {
      try {
        const [authorizationState, authResult] = await Promise.all([
          getBankAppAuthorizationState(),
          supabase.auth.getUser(),
        ])
        if (authResult.error || !authResult.data?.user) {
          throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
        }

        const [accountsResponse, mappingsResult] = await Promise.all([
          apiFetch('/api/cuentas', { cache: 'no-store' }),
          supabase
            .from('account_notification_sources')
            .select('id, source_app, source_label, account_id, is_active')
            .eq('user_id', authResult.data.user.id),
        ])
        const accountRows = await accountsResponse.json().catch(() => null)
        if (!accountsResponse.ok) {
          throw new Error(
            accountRows?.error ||
              'No se pudieron consultar los saldos de tus cuentas.',
          )
        }
        if (!Array.isArray(accountRows)) {
          throw new Error('La respuesta de cuentas no es válida.')
        }
        if (mappingsResult.error) throw mappingsResult.error

        if (!active) return
        const currentApps = Array.isArray(authorizationState.apps)
          ? authorizationState.apps
          : []
        const currentAuthorized = Array.isArray(
          authorizationState.authorizedPackages,
        )
          ? authorizationState.authorizedPackages
          : []
        setApps(currentApps)
        setAuthorizedPackages(currentAuthorized)
        setSelectedPackages(currentAuthorized)
        setSetupAccounts(accountRows)
        setSetupMappings(mappingsResult.data || [])
      } catch (loadError) {
        if (active)
          setError(
            loadError?.message ||
              'No se pudo cargar la configuración bancaria.',
          )
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadSetup()
    return () => {
      active = false
    }
  }, [isNative])

  const visibleApps = useMemo(() => {
    const installed = apps
      .filter(
        (app) =>
          getBankAppDescriptor(app) ||
          selectedPackages.includes(app.packageName),
      )
      .map((app) => {
        const manuallyAuthorized = selectedPackages.includes(app.packageName)
        return {
          ...app,
          manuallyAuthorized,
          descriptor: getBankAppDescriptor({ ...app, manuallyAuthorized }),
        }
      })
    const missing = selectedPackages
      .filter(
        (packageName) => !apps.some((app) => app.packageName === packageName),
      )
      .map((packageName) => {
        const app = {
          packageName,
          label: packageName.split('.').slice(-2).join('.'),
          manuallyAuthorized: true,
          unavailable: true,
        }
        return { ...app, descriptor: getBankAppDescriptor(app) }
      })
    return [...installed, ...missing]
      .filter(
        (app) =>
          String(app.label || app.packageName)
            .toLocaleLowerCase('es')
            .includes(search.toLocaleLowerCase('es')) ||
          String(app.packageName)
            .toLocaleLowerCase('es')
            .includes(search.toLocaleLowerCase('es')),
      )
      .sort((a, b) => {
        const aName = a.descriptor?.sourceLabel || a.label || a.packageName
        const bName = b.descriptor?.sourceLabel || b.label || b.packageName
        return aName.localeCompare(bName, 'es')
      })
  }, [apps, selectedPackages, search])

  const selectedAppsForPlan = useMemo(
    () =>
      selectedPackages.flatMap((packageName) => {
        const app = apps.find((item) => item.packageName === packageName)
        return app ? [{ ...app, manuallyAuthorized: true }] : []
      }),
    [apps, selectedPackages],
  )

  const accountSetupPlan = useMemo(
    () =>
      buildBankAccountProvisioningPlan({
        apps: selectedAppsForPlan,
        accounts: setupAccounts,
        mappings: setupMappings,
      }),
    [selectedAppsForPlan, setupAccounts, setupMappings],
  )

  useEffect(() => {
    if (loading) return
    const planPackages = new Set(
      accountSetupPlan.map((entry) => entry.packageName),
    )
    setBalanceInputs((current) => {
      const next = Object.fromEntries(
        Object.entries(current).filter(([packageName]) =>
          planPackages.has(packageName),
        ),
      )
      for (const entry of accountSetupPlan) {
        if (next[entry.packageName] === undefined) {
          next[entry.packageName] = formatAccountBalanceInput(
            entry.account?.balance ?? 0,
          )
        }
      }
      return next
    })
  }, [accountSetupPlan, loading])

  const togglePackage = (packageName, checked) => {
    setSelectedPackages((current) =>
      checked
        ? [...new Set([...current, packageName])]
        : current.filter((value) => value !== packageName),
    )
  }

  const updateBalanceInput = (packageName, value) => {
    setBalanceInputs((current) => ({ ...current, [packageName]: value }))
  }

  const saveSelection = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')

      const invalidBalance = accountSetupPlan.find(
        (entry) =>
          parseAccountBalance(
            balanceInputs[entry.packageName] ??
              formatAccountBalanceInput(entry.account?.balance ?? 0),
          ) == null,
      )
      if (invalidBalance) {
        throw new Error(
          `Revisa el saldo de ${invalidBalance.sourceLabel}. Introduce una cantidad válida, por ejemplo 750,50.`,
        )
      }

      const selectedApps = selectedAppsForPlan
      const result = await provisionBankAppAccounts({
        supabase,
        userId: authData.user.id,
        apps: selectedApps,
        authorizedPackages: selectedPackages,
        previousAuthorizedPackages: authorizedPackages,
        balanceInputsByPackage: balanceInputs,
        apiRequest: apiFetch,
      })

      const saved = await saveBankAppAuthorizations(selectedPackages)
      const nextPackages = saved.authorizedPackages || selectedPackages
      setAuthorizedPackages(nextPackages)
      setSelectedPackages(nextPackages)

      const parts = []
      if (result.created.length) {
        parts.push(
          `${result.created.length} cuenta nueva${result.created.length === 1 ? '' : 's'} creada${result.created.length === 1 ? '' : 's'}`,
        )
      }
      if (result.reused.length) {
        parts.push(
          `${result.reused.length} cuenta existente${result.reused.length === 1 ? '' : 's'} vinculada${result.reused.length === 1 ? '' : 's'}`,
        )
      }
      if (result.balanceUpdated.length) {
        parts.push(
          `saldo actualizado en ${result.balanceUpdated.length} cuenta${result.balanceUpdated.length === 1 ? '' : 's'}`,
        )
      }
      if (result.deactivated.length) {
        parts.push(
          `${result.deactivated.length} vinculación${result.deactivated.length === 1 ? '' : 'es'} desactivada${result.deactivated.length === 1 ? '' : 's'}`,
        )
      }
      setNotice(
        parts.length
          ? `${parts.join(' · ')}. Los movimientos históricos se conservan y no se crean ingresos ni gastos ficticios.`
          : 'No hay aplicaciones bancarias seleccionadas. No se han creado ni modificado cuentas.',
      )
      onComplete?.(result)
    } catch (saveError) {
      setError(
        saveError?.message || 'No se pudo guardar la configuración bancaria.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={compact ? 'space-y-4' : 'space-y-5'}>
      {!compact && (
        <header>
          <h3 className="text-sm font-semibold text-slate-100">
            Tus aplicaciones bancarias
          </h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Selecciona las aplicaciones que pueden generar movimientos
            pendientes y revisa el saldo real de cada cuenta antes de guardar.
          </p>
        </header>
      )}

      {!isNative ? (
        <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-sm font-semibold text-white">
            Configuración desde Finanzas Preview
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            La selección de aplicaciones instaladas y sus autorizaciones solo
            está disponible en la APK Android.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-sky-300" />
              <h3 className="text-sm font-semibold text-white">
                Aplicaciones financieras detectadas
              </h3>
            </div>
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              {selectedPackages.length} seleccionadas
            </span>
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 focus-within:border-emerald-500">
            <span className="sr-only">Buscar banco o aplicación</span>
            <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar banco o aplicación…"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-400"
            />
          </label>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" /> Buscando aplicaciones
              y saldos…
            </div>
          ) : visibleApps.length === 0 ? (
            <div className="py-8 text-center">
              <Smartphone className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm text-slate-300">
                No se han encontrado aplicaciones bancarias reconocidas.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Puedes volver a esta configuración cuando instales o actualices
                una app financiera.
              </p>
            </div>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {visibleApps.map((app) => {
                const descriptor = app.descriptor || getBankAppDescriptor(app)
                const checked = selectedPackages.includes(app.packageName)
                return (
                  <label
                    key={app.packageName}
                    className={
                      'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-3 ' +
                      (checked
                        ? 'border-emerald-700/60 bg-emerald-950/20'
                        : 'border-white/[0.06] bg-slate-950/60')
                    }
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      {app.iconDataUrl ? (
                        <img
                          src={app.iconDataUrl}
                          alt=""
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded-xl bg-slate-800 object-contain p-0.5"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400">
                          <Smartphone className="h-5 w-5" />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-white">
                          {descriptor?.sourceLabel || app.label}
                        </span>
                        <span className="block truncate text-xs text-slate-400">
                          {app.packageName}
                        </span>
                        {descriptor ? (
                          <span className="mt-1 inline-flex rounded-full bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-200">
                            {descriptor.type}
                          </span>
                        ) : (
                          <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-200">
                            Autorizada · aplicación no instalada
                          </span>
                        )}
                        {descriptor?.createsAccount === false && (
                          <span className="mt-1 block text-xs leading-5 text-slate-400">
                            Para tarjetas cuyo banco no avisa. No crea cuenta:
                            el gasto va a la cuenta del banco de la tarjeta.
                          </span>
                        )}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        togglePackage(app.packageName, event.target.checked)
                      }
                      className="h-4 w-4 shrink-0 accent-emerald-500"
                    />
                  </label>
                )
              })}
            </div>
          )}
          <div className="mt-4 rounded-xl border border-sky-900/60 bg-sky-950/20 p-3">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <p className="text-xs leading-5 text-slate-300">
                Cada aplicación seleccionada tendrá una cuenta asociada. Las
                cuentas nuevas recibirán el saldo inicial que indiques. En las
                cuentas existentes se mostrará el saldo calculado actualmente;
                solo se ajustará si cambias el importe. El historial de
                movimientos no se altera.
              </p>
            </div>
          </div>
        </div>
      )}

      {isNative && !loading && accountSetupPlan.length > 0 && (
        <section className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4 sm:p-5">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Saldo de cada cuenta
            </h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Comprueba el saldo que aparece en tu banco. Finanzas lo utilizará
              como saldo inicial o actual sin registrar un ingreso artificial.
            </p>
          </div>
          <div className="mt-3 space-y-3">
            {accountSetupPlan.map((entry) => {
              const existingAccount = Boolean(entry.account)
              const currencyCode =
                entry.account?.currencyCode ||
                entry.account?.currency_code ||
                'EUR'
              const currentValue =
                balanceInputs[entry.packageName] ??
                formatAccountBalanceInput(entry.account?.balance ?? 0)
              return (
                <article
                  key={entry.packageName}
                  className="rounded-xl border border-white/[0.06] bg-slate-950/70 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-semibold text-white">
                        {entry.sourceLabel}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {existingAccount
                          ? `Se reutilizará «${entry.account.name}»`
                          : 'Se creará una cuenta nueva'}
                      </p>
                    </div>
                    <span
                      className={
                        'rounded-full px-2 py-1 text-xs font-semibold ' +
                        (existingAccount
                          ? 'bg-sky-500/10 text-sky-300'
                          : 'bg-emerald-500/10 text-emerald-300')
                      }
                    >
                      {existingAccount ? 'Cuenta existente' : 'Cuenta nueva'}
                    </span>
                  </div>
                  <label className="mt-3 block text-xs font-medium text-slate-300">
                    {existingAccount
                      ? `Saldo actual (${currencyCode})`
                      : `Saldo inicial (${currencyCode})`}
                    <span className="mt-1.5 flex items-center rounded-xl border border-white/10 bg-slate-900 px-3 focus-within:border-emerald-500">
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={currentValue}
                        onChange={(event) =>
                          updateBalanceInput(
                            entry.packageName,
                            event.target.value,
                          )
                        }
                        aria-label={`Saldo ${existingAccount ? 'actual' : 'inicial'} de ${entry.sourceLabel}`}
                        className="min-w-0 flex-1 bg-transparent py-2.5 text-base font-semibold tabular-nums text-white outline-none"
                        placeholder="0,00"
                      />
                      <span className="ml-2 text-xs text-slate-400">
                        {currencyCode}
                      </span>
                    </span>
                  </label>
                  <p className="mt-1.5 text-xs leading-5 text-slate-400">
                    {existingAccount
                      ? 'Se muestra el saldo actual calculado. Si lo corriges, se ajustará sin crear movimientos nuevos.'
                      : 'Introduce cuánto dinero tienes en esta cuenta ahora. Este importe será su saldo inicial.'}
                  </p>
                </article>
              )
            })}
          </div>
        </section>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-3 text-xs text-rose-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-200"
        >
          {notice}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onComplete && (
          <button
            type="button"
            onClick={() => onComplete(null)}
            disabled={saving}
            className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            Configurar más tarde
          </button>
        )}
        <button
          type="button"
          onClick={saveSelection}
          disabled={!isNative || loading || saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {saving ? 'Guardando cuentas…' : 'Guardar y crear cuentas'}
        </button>
      </div>
    </section>
  )
}
