import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Loader2, Search, ShieldCheck, Smartphone } from 'lucide-react'
import { isFinanzasAndroid, getBankAppAuthorizationState, saveBankAppAuthorizations } from '@/lib/native-captures'
import { supabase } from '@/lib/supabase'
import { getBankAppDescriptor, provisionBankAppAccounts } from '@/lib/bank-account-provisioning'

export default function BankAppAuthorizationSetup({ onComplete, compact = false }) {
  const isNative = isFinanzasAndroid()
  const [apps, setApps] = useState([])
  const [authorizedPackages, setAuthorizedPackages] = useState([])
  const [selectedPackages, setSelectedPackages] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    if (!isNative) {
      setLoading(false)
      return () => { active = false }
    }

    getBankAppAuthorizationState()
      .then((state) => {
        if (!active) return
        const currentApps = Array.isArray(state.apps) ? state.apps : []
        const currentAuthorized = Array.isArray(state.authorizedPackages) ? state.authorizedPackages : []
        setApps(currentApps)
        setAuthorizedPackages(currentAuthorized)
        setSelectedPackages(currentAuthorized)
      })
      .catch((loadError) => {
        if (active) setError(loadError?.message || 'No se pudieron consultar las aplicaciones del móvil.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [isNative])

  const visibleApps = useMemo(() => {
    const installed = apps
      .filter((app) => getBankAppDescriptor(app) || selectedPackages.includes(app.packageName))
      .map((app) => {
        const manuallyAuthorized = selectedPackages.includes(app.packageName)
        return { ...app, manuallyAuthorized, descriptor: getBankAppDescriptor({ ...app, manuallyAuthorized }) }
      })
    const missing = selectedPackages
      .filter((packageName) => !apps.some((app) => app.packageName === packageName))
      .map((packageName) => {
        const app = { packageName, label: packageName.split('.').slice(-2).join('.'), manuallyAuthorized: true, unavailable: true }
        return { ...app, descriptor: getBankAppDescriptor(app) }
      })
    return [...installed, ...missing]
      .filter((app) => (String(app.label || app.packageName)).toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')) ||
        String(app.packageName).toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')))
      .sort((a, b) => {
        const aName = a.descriptor?.sourceLabel || a.label || a.packageName
        const bName = b.descriptor?.sourceLabel || b.label || b.packageName
        return aName.localeCompare(bName, 'es')
      })
  }, [apps, selectedPackages, search])

  const togglePackage = (packageName, checked) => {
    setSelectedPackages((current) => checked
      ? [...new Set([...current, packageName])]
      : current.filter((value) => value !== packageName))
  }

  const saveSelection = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')

      const selectedApps = selectedPackages.map((packageName) => {
        const app = apps.find((item) => item.packageName === packageName)
        return app
          ? { ...app, manuallyAuthorized: true }
          : { packageName, label: packageName.split('.').slice(-2).join('.'), manuallyAuthorized: true }
      })
      const result = await provisionBankAppAccounts({
        supabase,
        userId: authData.user.id,
        apps: selectedApps,
        previousAuthorizedPackages: authorizedPackages,
      })
      const saved = await saveBankAppAuthorizations(selectedPackages)
      const nextPackages = saved.authorizedPackages || selectedPackages
      setAuthorizedPackages(nextPackages)
      setSelectedPackages(nextPackages)

      const createdCount = result.created.length
      const reusedCount = result.reused.length
      const parts = []
      if (createdCount) parts.push(`${createdCount} cuenta${createdCount === 1 ? '' : 's'} nueva${createdCount === 1 ? '' : 's'} creada${createdCount === 1 ? '' : 's'}`)
      if (reusedCount) parts.push(`${reusedCount} cuenta${reusedCount === 1 ? '' : 's'} existente${reusedCount === 1 ? '' : 's'} reutilizada${reusedCount === 1 ? '' : 's'}`)
      if (result.deactivated.length) parts.push(`${result.deactivated.length} vinculación${result.deactivated.length === 1 ? '' : 'es'} desactivada${result.deactivated.length === 1 ? '' : 's'}`)
      setNotice(parts.length
        ? `${parts.join(' · ')}. Las cuentas conservan sus saldos e historial.`
        : 'No hay aplicaciones bancarias seleccionadas. No se han creado ni modificado cuentas.')
      onComplete?.(result)
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo guardar la configuración bancaria.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={compact ? 'space-y-4' : 'space-y-5'}>
      {!compact && (
        <header>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">APLICACIONES AUTORIZADAS</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-white">Tus aplicaciones bancarias</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">Selecciona las aplicaciones que pueden generar movimientos pendientes. Finanzas creará o reutilizará automáticamente su cuenta correspondiente.</p>
        </header>
      )}

      {!isNative ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-sm font-semibold text-white">Configuración desde Finanzas Preview</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">La selección de aplicaciones instaladas y sus autorizaciones solo está disponible en la APK Android.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-sky-300" />
              <h3 className="text-sm font-semibold text-white">Aplicaciones financieras detectadas</h3>
            </div>
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">{selectedPackages.length} seleccionadas</span>
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5">
            <Search className="h-4 w-4 text-slate-500" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar banco o aplicación…" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500" />
          </label>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /> Buscando aplicaciones…</div>
          ) : visibleApps.length === 0 ? (
            <div className="py-8 text-center">
              <Smartphone className="mx-auto h-7 w-7 text-slate-600" />
              <p className="mt-2 text-sm text-slate-300">No se han encontrado aplicaciones bancarias reconocidas.</p>
              <p className="mt-1 text-xs text-slate-500">Puedes volver a esta configuración cuando instales o actualices una app financiera.</p>
            </div>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {visibleApps.map((app) => {
                const descriptor = app.descriptor || getBankAppDescriptor(app)
                const checked = selectedPackages.includes(app.packageName)
                return (
                  <label key={app.packageName} className={'flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-3 ' + (checked ? 'border-emerald-700/60 bg-emerald-950/20' : 'border-slate-800 bg-slate-950/60')}>
                    <span className="flex min-w-0 items-center gap-3">
                      {app.iconDataUrl ? <img src={app.iconDataUrl} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-xl bg-slate-800 object-contain p-0.5" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400"><Smartphone className="h-5 w-5" /></span>}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-white">{descriptor?.sourceLabel || app.label}</span>
                        <span className="block truncate text-[10px] text-slate-500">{app.packageName}</span>
                        {descriptor ? <span className="mt-1 inline-flex rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">{descriptor.type}</span> : <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">Autorizada · aplicación no instalada</span>}
                      </span>
                    </span>
                    <input type="checkbox" checked={checked} onChange={(event) => togglePackage(app.packageName, event.target.checked)} className="h-4 w-4 shrink-0 accent-emerald-500" />
                  </label>
                )
              })}
            </div>
          )}
          <div className="mt-4 rounded-xl border border-sky-900/60 bg-sky-950/20 p-3">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <p className="text-[11px] leading-5 text-slate-300">Cada app autorizada tendrá su propia cuenta. Antes de crearla, Finanzas reutiliza una cuenta existente con el mismo nombre o entidad. Las cuentas nuevas empiezan en 0 €; podrás ajustar su saldo inicial desde «Cuentas y saldos». No se modifican movimientos ni saldos de cuentas reutilizadas.</p>
            </div>
          </div>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-3 text-xs text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-200">{notice}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onComplete && (
          <button type="button" onClick={() => onComplete(null)} disabled={saving} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50">
            Configurar más tarde
          </button>
        )}
        <button type="button" onClick={saveSelection} disabled={!isNative || loading || saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          {saving ? 'Creando cuentas…' : 'Guardar y crear cuentas'}
        </button>
      </div>
    </section>
  )
}
