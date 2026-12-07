import FinanceSelect from '@/components/ui/FinanceSelect'
import { useCallback, useEffect, useState } from 'react'
import {
  BellOff,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { LocalNotifications } from '@capacitor/local-notifications'
import { supabase } from '@/lib/supabase'
import {
  DEFAULT_REMINDER_PREFERENCES,
  getNativeReminderData,
  hasNativeReminderPlugin,
  requestNativeReminderPermission,
  syncNativeReminders,
} from '@/lib/native-reminders'

const TEST_NOTIFICATION_ID = 1_399_999_999

function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ' +
        (checked ? 'bg-emerald-500' : 'bg-slate-600')
      }
    >
      <span
        className={
          'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ' +
          (checked ? 'translate-x-5' : 'translate-x-0.5')
        }
      />
    </button>
  )
}

export default function NativeReminderSettings() {
  const [preferences, setPreferences] = useState(DEFAULT_REMINDER_PREFERENCES)
  const [fixedPayments, setFixedPayments] = useState([])
  const [permission, setPermission] = useState('prompt')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [scheduledCount, setScheduledCount] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (!hasNativeReminderPlugin()) {
        throw new Error(
          'Esta APK no tiene enlazado el servicio nativo de notificaciones. Instala la versión actualizada de Finanzas.',
        )
      }
      const [
        {
          data: { user },
          error: userError,
        },
        checkedPermission,
      ] = await Promise.all([
        supabase.auth.getUser(),
        LocalNotifications.checkPermissions(),
      ])
      if (userError) throw userError
      if (!user)
        throw new Error('Tu sesión ha caducado. Vuelve a iniciar sesión.')

      // Ask for Android's native permission the first time the user opens Avisos.
      // This is a contextual request at the point of use, not a surprise at login.
      let devicePermission = checkedPermission
      if (
        ['prompt', 'prompt-with-rationale'].includes(devicePermission.display)
      ) {
        devicePermission = await LocalNotifications.requestPermissions()
      }
      setPermission(devicePermission.display || 'prompt')
      const data = await getNativeReminderData(supabase, user.id)
      setPreferences(data.preferences)
      setFixedPayments(data.fixedPayments)
      if (devicePermission.display === 'granted') {
        const result = await syncNativeReminders(data)
        setScheduledCount(result.scheduled)
      }
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar los recordatorios.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const activate = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await requestNativeReminderPermission()
      setPermission(result.display || 'prompt')
      if (result.display !== 'granted') {
        throw new Error(
          result.display === 'denied'
            ? 'El permiso está bloqueado. Actívalo en Ajustes de Android > Aplicaciones > Finanzas > Notificaciones.'
            : 'No se concedió el permiso de notificaciones.',
        )
      }
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user)
        throw new Error('Inicia sesión para activar los recordatorios.')
      const data = await getNativeReminderData(supabase, user.id)
      const resultSync = await syncNativeReminders(data)
      setScheduledCount(resultSync.scheduled)
      setNotice(
        resultSync.scheduled +
          ' avisos están programados en este móvil, incluidos los recordatorios y las alertas inteligentes calculadas al sincronizar.',
      )
    } catch (activateError) {
      setError(
        activateError.message || 'No se pudieron activar los recordatorios.',
      )
    } finally {
      setSaving(false)
    }
  }

  const savePreferences = async (patch) => {
    const next = { ...preferences, ...patch, timezone: 'Europe/Madrid' }
    setPreferences(next)
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user)
        throw new Error('Tu sesión ha caducado. Vuelve a iniciar sesión.')
      const { error: saveError } = await supabase
        .from('notification_preferences')
        .upsert(
          {
            user_id: user.id,
            ...next,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' },
        )
      if (saveError) throw saveError

      if (permission === 'granted') {
        const data = await getNativeReminderData(supabase, user.id)
        const result = await syncNativeReminders(data)
        setScheduledCount(result.scheduled)
      }
      setNotice('Preferencias guardadas y avisos actualizados.')
    } catch (saveError) {
      setError(saveError.message || 'No se pudieron guardar las preferencias.')
      await load()
    } finally {
      setSaving(false)
    }
  }

  const savePaymentReminder = async (paymentId, enabled) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!user)
        throw new Error('Tu sesión ha caducado. Vuelve a iniciar sesión.')
      const { error: updateError } = await supabase
        .from('fixed_payments')
        .update({
          notification_enabled: enabled,
          updated_at: new Date().toISOString(),
        })
        .eq('id', paymentId)
        .eq('user_id', user.id)
      if (updateError) throw updateError
      setFixedPayments((current) =>
        current.map((item) =>
          item.id === paymentId
            ? { ...item, notification_enabled: enabled }
            : item,
        ),
      )
      if (permission === 'granted') {
        const data = await getNativeReminderData(supabase, user.id)
        const result = await syncNativeReminders(data)
        setScheduledCount(result.scheduled)
      }
      setNotice(
        enabled
          ? 'Aviso activado para este pago.'
          : 'Aviso desactivado para este pago.',
      )
    } catch (updateError) {
      setError(
        updateError.message || 'No se pudo actualizar el aviso del pago.',
      )
      await load()
    } finally {
      setSaving(false)
    }
  }

  const testNotification = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (permission !== 'granted')
        throw new Error('Primero activa el permiso de notificaciones.')
      const pending = await LocalNotifications.getPending()
      if (
        (pending.notifications || []).some(
          (item) => item.id === TEST_NOTIFICATION_ID,
        )
      ) {
        await LocalNotifications.cancel({
          notifications: [{ id: TEST_NOTIFICATION_ID }],
        })
      }
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title: 'Finanzas está lista',
            body: 'Las notificaciones de tu móvil funcionan correctamente.',
            schedule: {
              at: new Date(Date.now() + 6000),
              allowWhileIdle: false,
            },
            channelId: 'finanzas-reminders',
            smallIcon: 'ic_stat_finanzas',
            iconColor: '#18B887',
            isExactNotification: false,
          },
        ],
      })
      setNotice('Prueba preparada. Bloquea la pantalla y espera unos segundos.')
    } catch (testError) {
      setError(
        testError.message || 'No se pudo programar la notificación de prueba.',
      )
    } finally {
      setSaving(false)
    }
  }

  const permissionGranted = permission === 'granted'
  const busy = loading || saving
  const enabledPayments = fixedPayments.filter(
    (item) => item.notification_enabled,
  ).length

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 pb-8">
      <h1 className="sr-only">Recordatorios</h1>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-800/60 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
        <div className="flex items-center gap-3.5 p-4">
          <span
            className={
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ' +
              (permissionGranted
                ? 'bg-emerald-500/15 text-emerald-300'
                : permission === 'denied'
                  ? 'bg-rose-500/15 text-rose-300'
                  : 'bg-amber-500/15 text-amber-300')
            }
          >
            {permissionGranted ? (
              <BellRing className="h-6 w-6" strokeWidth={1.8} />
            ) : (
              <BellOff className="h-6 w-6" strokeWidth={1.8} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-slate-100">
              {permissionGranted
                ? 'Avisos activados'
                : permission === 'denied'
                  ? 'Avisos bloqueados'
                  : 'Avisos sin activar'}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {loading ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" /> Cargando…
                </span>
              ) : permissionGranted ? (
                scheduledCount == null ? (
                  'Calculando los próximos avisos'
                ) : (
                  <>
                    <span className="font-semibold tabular-nums text-slate-200">
                      {scheduledCount}
                    </span>{' '}
                    {scheduledCount === 1
                      ? 'aviso programado en este móvil'
                      : 'avisos programados en este móvil'}
                  </>
                )
              ) : (
                'Permite las notificaciones para recibir tus recordatorios.'
              )}
            </p>
          </div>
        </div>
        <div className="flex gap-2 border-t border-white/[0.06] px-4 py-3">
          {permissionGranted ? (
            <button
              type="button"
              onClick={testNotification}
              disabled={busy}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
            >
              <Send className="h-4 w-4" /> Enviar prueba
            </button>
          ) : null}
          <button
            type="button"
            onClick={activate}
            disabled={busy}
            className={
              'inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition disabled:opacity-50 ' +
              (permissionGranted
                ? 'border border-slate-700 text-slate-200 hover:bg-slate-800'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400')
            }
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {permissionGranted ? 'Sincronizar' : 'Activar avisos'}
          </button>
        </div>
        {permission === 'denied' && (
          <p className="border-t border-white/[0.06] px-4 py-3 text-xs leading-5 text-amber-200/90">
            Android tiene bloqueadas las notificaciones de Finanzas. Actívalas
            en Ajustes del móvil › Aplicaciones › Finanzas › Notificaciones.
          </p>
        )}
      </div>

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 px-1 text-xs text-emerald-300"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {notice}
        </p>
      )}

      <SettingsGroup title="Cuándo avisarte" icon={Clock3}>
        <SettingsRow
          title="Antelación"
          description="Días antes del vencimiento"
        >
          <FinanceSelect
            value={preferences.reminder_days_before}
            disabled={busy}
            aria-label="Días de antelación"
            onChange={(event) =>
              savePreferences({
                reminder_days_before: Number(event.target.value),
              })
            }
            className="min-h-10 w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
          >
            {[1, 2, 3, 5, 7].map((days) => (
              <option key={days} value={days}>
                {days} {days === 1 ? 'día' : 'días'}
              </option>
            ))}
          </FinanceSelect>
        </SettingsRow>
        <SettingsRow title="Hora" description="Hora de España peninsular">
          <FinanceSelect
            value={preferences.reminder_hour}
            disabled={busy}
            aria-label="Hora del aviso"
            onChange={(event) =>
              savePreferences({ reminder_hour: Number(event.target.value) })
            }
            className="min-h-10 w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
          >
            {[7, 8, 9, 10, 11, 12, 18, 19, 20].map((hour) => (
              <option key={hour} value={hour}>
                {String(hour).padStart(2, '0')}:00
              </option>
            ))}
          </FinanceSelect>
        </SettingsRow>
        <SettingsRow
          title="Aviso el mismo día"
          description="Otro aviso cuando llega la fecha"
        >
          <Switch
            checked={preferences.same_day_enabled}
            disabled={busy}
            label="Aviso el mismo día"
            onChange={(value) => savePreferences({ same_day_enabled: value })}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Pagos y cuotas" icon={CalendarClock}>
        <SettingsRow
          title="Pagos fijos"
          description="Alquiler, teléfono y otros pagos recurrentes"
        >
          <Switch
            checked={preferences.fixed_payments_enabled}
            disabled={busy}
            label="Recordatorios de pagos fijos"
            onChange={(value) =>
              savePreferences({ fixed_payments_enabled: value })
            }
          />
        </SettingsRow>
        {preferences.fixed_payments_enabled && fixedPayments.length > 0 && (
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/40">
              <span className="min-w-0 flex-1">Elegir qué pagos avisar</span>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] tabular-nums text-slate-300">
                {enabledPayments}/{fixedPayments.length}
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500 transition group-open:rotate-180" />
            </summary>
            <div className="divide-y divide-white/[0.05] bg-slate-950/40">
              {fixedPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 pl-6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-200">
                      {payment.name}
                    </p>
                    <p className="text-xs tabular-nums text-slate-500">
                      {new Intl.NumberFormat('es-ES', {
                        style: 'currency',
                        useGrouping: 'always',
                        currency: payment.currency_code || 'EUR',
                      }).format(Number(payment.amount || 0))}
                      {payment.next_due_on
                        ? ' · ' +
                          new Date(
                            String(payment.next_due_on).slice(0, 10) +
                              'T12:00:00',
                          ).toLocaleDateString('es-ES', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : ''}
                    </p>
                  </div>
                  <Switch
                    checked={Boolean(payment.notification_enabled)}
                    disabled={busy || !permissionGranted}
                    label={'Aviso para ' + payment.name}
                    onChange={(value) => savePaymentReminder(payment.id, value)}
                  />
                </div>
              ))}
              {!permissionGranted && (
                <p className="px-4 py-2.5 text-[11px] text-amber-300">
                  Activa primero los avisos para cambiar estos pagos.
                </p>
              )}
            </div>
          </details>
        )}
        <SettingsRow
          title="Cuotas pendientes"
          description="Compras a plazos antes de su vencimiento"
        >
          <Switch
            checked={preferences.installments_enabled}
            disabled={busy}
            label="Recordatorios de cuotas"
            onChange={(value) =>
              savePreferences({ installments_enabled: value })
            }
          />
        </SettingsRow>
        <SettingsRow
          title="Cuotas vencidas"
          description="Si una cuota sigue sin pagar tras su fecha"
        >
          <Switch
            checked={preferences.overdue_installments_enabled}
            disabled={busy}
            label="Alertas de cuotas vencidas"
            onChange={(value) =>
              savePreferences({ overdue_installments_enabled: value })
            }
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup
        title="Alertas inteligentes"
        icon={Sparkles}
        footer="Se calculan con tus movimientos, presupuestos, cuotas y saldos. Nunca modifican tus datos."
      >
        <SettingsRow
          title="Límites de presupuesto"
          description="Al llegar al 50 %, 80 % y 100 %"
        >
          <Switch
            checked={preferences.budget_alerts_enabled}
            disabled={busy}
            label="Alertas de presupuesto"
            onChange={(value) =>
              savePreferences({ budget_alerts_enabled: value })
            }
          />
        </SettingsRow>
        <SettingsRow
          title="Saldo insuficiente"
          description="Si tu saldo libre no cubre los próximos pagos"
        >
          <Switch
            checked={preferences.balance_alerts_enabled}
            disabled={busy}
            label="Alertas de saldo insuficiente"
            onChange={(value) =>
              savePreferences({ balance_alerts_enabled: value })
            }
          />
        </SettingsRow>
        <SettingsRow
          title="Resumen de compromisos"
          description="Un aviso diario con lo que tienes que pagar"
        >
          <Switch
            checked={preferences.commitment_summary_enabled}
            disabled={busy}
            label="Resumen de compromisos"
            onChange={(value) =>
              savePreferences({ commitment_summary_enabled: value })
            }
          />
        </SettingsRow>
        {preferences.commitment_summary_enabled && (
          <SettingsRow
            title="Periodo del resumen"
            description="Días que incluye el resumen"
          >
            <FinanceSelect
              value={preferences.commitment_summary_days}
              disabled={busy}
              aria-label="Días del resumen"
              onChange={(event) =>
                savePreferences({
                  commitment_summary_days: Number(event.target.value),
                })
              }
              className="min-h-10 w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            >
              {[3, 7, 14, 30].map((days) => (
                <option key={days} value={days}>
                  {days} días
                </option>
              ))}
            </FinanceSelect>
          </SettingsRow>
        )}
      </SettingsGroup>

      <details className="group rounded-2xl border border-white/[0.06] bg-slate-900/60 px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-slate-300">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Cómo funcionan los avisos
          <ChevronDown className="ml-auto h-4 w-4 text-slate-500 transition group-open:rotate-180" />
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-5 text-slate-400">
          <li>
            Se guardan como alarmas del propio Android y llegan aunque cierres
            Finanzas.
          </li>
          <li>
            El ahorro de batería puede retrasar o agrupar algún aviso. «Forzar
            detención» los cancela hasta que vuelvas a abrir la app.
          </li>
          <li>
            Tus preferencias se guardan en tu cuenta. Android decide el sonido y
            cómo se muestran.
          </li>
        </ul>
      </details>
    </section>
  )
}

function SettingsGroup({ title, icon: Icon, footer, children }) {
  return (
    <div>
      <h2 className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-400">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {title}
      </h2>
      <div className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
        {children}
      </div>
      {footer && (
        <p className="mt-1.5 px-1 text-[11px] leading-4 text-slate-500">
          {footer}
        </p>
      )}
    </div>
  )
}

function SettingsRow({ title, description, children }) {
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-100">{title}</p>
        {description && (
          <p className="mt-0.5 text-xs leading-4 text-slate-500">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
