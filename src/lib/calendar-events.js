const pad = (value) => String(value).padStart(2, '0')
const dateKey = (date) =>
  date.getFullYear() +
  '-' +
  pad(date.getMonth() + 1) +
  '-' +
  pad(date.getDate())

function parseDate(value) {
  if (!value) return null
  const raw = String(value).slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (match) {
    const date = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
    )
    return date.getFullYear() === Number(match[1]) &&
      date.getMonth() === Number(match[2]) - 1 &&
      date.getDate() === Number(match[3])
      ? date
      : null
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
}

function addMonthsClamped(date, amount) {
  const result = new Date(date.getFullYear(), date.getMonth() + amount, 1)
  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate()
  result.setDate(Math.min(date.getDate(), lastDay))
  return result
}

function frequencyStep(frequency) {
  const value = String(frequency || 'mensual').toLowerCase()
  if (value.includes('seman') || value.includes('weekly')) return { days: 7 }
  if (value.includes('quinc') || value.includes('biweekly')) return { days: 14 }
  if (value.includes('trimes') || value.includes('quarter'))
    return { months: 3 }
  if (value.includes('anual') || value.includes('yearly')) return { months: 12 }
  return { months: 1 }
}

function shiftDate(date, index, step) {
  return step.days
    ? new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate() + index * step.days,
      )
    : addMonthsClamped(date, index * step.months)
}

function insideRange(date, monthStart, monthEnd) {
  return Boolean(date && date >= monthStart && date <= monthEnd)
}

export function buildCalendarEvents(
  fixedPayments,
  installmentPlans,
  expenses,
  monthStart,
  monthEnd,
) {
  const events = []
  const linkedTransactionIds = new Set()

  // Los pagos fijos anteriores se reconstruyen desde su historial. Es importante
  // porque next_due_on avanza al registrar un pago y no debe desaparecer del mes.
  fixedPayments.forEach((payment) => {
    const history = Array.isArray(payment.historialPagos)
      ? payment.historialPagos
      : []
    history.forEach((record, index) => {
      if (record.transactionId)
        linkedTransactionIds.add(String(record.transactionId))
      const dueDate = parseDate(record.vencimiento || record.periodo)
      if (!insideRange(dueDate, monthStart, monthEnd)) return
      const dueKey = dateKey(dueDate)
      const periodKey = String(
        record.periodo || record.vencimiento || dueKey,
      ).slice(0, 10)
      const paidOn = record.fechaPago
        ? String(record.fechaPago).slice(0, 10)
        : ''
      const details = [
        paidOn ? 'Pagado el ' + paidOn : 'Pago registrado',
        record.cuenta ? 'Cuenta: ' + record.cuenta : '',
      ]
        .filter(Boolean)
        .join(' · ')
      events.push({
        id: 'fixed-record-' + payment.id + '-' + (record.id || index),
        date: dueKey,
        title: payment.nombre || 'Pago fijo',
        amount: Number(record.monto ?? payment.monto) || 0,
        type: 'fixed',
        status: 'paid',
        detail: details,
        fixedPaymentId: payment.id,
        periodKey,
        transactionId: record.transactionId || null,
        paidOn,
        account: record.cuenta || '',
        canPay: false,
        needsLinking: false,
      })
    })

    // Solo el next_due_on real es registrable. Las siguientes repeticiones son
    // previsiones y no se pueden pagar antes de que el backend las habilite.
    const firstDate = parseDate(payment.fechaInicio)
    if (!firstDate || payment.activo === false) return
    const step = frequencyStep(payment.frecuencia)
    for (let index = 0; index < 500; index += 1) {
      const date = shiftDate(firstDate, index, step)
      if (date > monthEnd) break
      if (!insideRange(date, monthStart, monthEnd)) continue
      const key = dateKey(date)
      const alreadyRecorded = history.some(
        (record) =>
          String(record.periodo || record.vencimiento || '').slice(0, 10) ===
          key,
      )
      if (alreadyRecorded) continue
      events.push({
        id: 'fixed-' + payment.id + '-' + key,
        date: key,
        title: payment.nombre || 'Pago fijo',
        amount: Number(payment.monto) || 0,
        type: 'fixed',
        status: 'planned',
        detail:
          index === 0 ? 'Próximo vencimiento' : 'Previsión de pago recurrente',
        fixedPaymentId: payment.id,
        periodKey: key,
        transactionId: null,
        canPay: index === 0 && payment.periodoBloqueado !== true,
        needsLinking: false,
      })
    }
  })

  installmentPlans.forEach((plan) => {
    const history = Array.isArray(plan.historialCuotas)
      ? plan.historialCuotas
      : []
    history.forEach((installment, index) => {
      if (installment.transactionId)
        linkedTransactionIds.add(String(installment.transactionId))
      const dueDate = parseDate(installment.fecha)
      if (!insideRange(dueDate, monthStart, monthEnd)) return
      const isPaid = Boolean(installment.pagada || installment.transactionId)
      const needsLinking = isPaid && !installment.transactionId
      const paidOn = installment.fechaPago
        ? String(installment.fechaPago).slice(0, 10)
        : ''
      events.push({
        id:
          'installment-' + plan.id + '-' + (installment.installmentId || index),
        date: dateKey(dueDate),
        title:
          (plan.concepto || plan.nombre || 'Compra a cuotas') +
          ' · cuota ' +
          (installment.numero || index + 1),
        amount: Number(installment.monto ?? plan.montoCuota) || 0,
        type: 'installment',
        status: isPaid ? 'paid' : 'planned',
        detail: needsLinking
          ? 'Marcada como pagada, falta vincular el gasto'
          : isPaid
            ? 'Cuota pagada' + (paidOn ? ' el ' + paidOn : '')
            : 'Vencimiento previsto',
        planId: plan.id,
        installmentId: installment.installmentId || null,
        installmentNumber: Number(installment.numero || index + 1),
        transactionId: installment.transactionId || null,
        paidOn,
        canPay:
          needsLinking ||
          (!isPaid &&
            plan.activo !== false &&
            Boolean(installment.installmentId)),
        needsLinking,
      })
    })

    // Compatibilidad con planes antiguos sin filas de historial. Se muestran
    // como previsión, pero no se ofrecen acciones sin el ID real de la cuota.
    if (!history.length && plan.activo !== false) {
      const firstDate = parseDate(plan.fechaInicio)
      const total = Number(plan.cuotasTotales || plan.cuotas || 0)
      if (!firstDate || total <= 0) return
      const step = frequencyStep(plan.frecuenciaPago || plan.frecuencia)
      const amount = Number(plan.montoCuota) || Number(plan.montoTotal) / total
      for (let index = 0; index < total; index += 1) {
        const date = shiftDate(firstDate, index, step)
        if (!insideRange(date, monthStart, monthEnd)) continue
        const isPaid = index < Number(plan.cuotasPagadas || 0)
        events.push({
          id: 'installment-forecast-' + plan.id + '-' + index,
          date: dateKey(date),
          title:
            (plan.concepto || plan.nombre || 'Compra a cuotas') +
            ' · cuota ' +
            (index + 1),
          amount,
          type: 'installment',
          status: isPaid ? 'paid' : 'planned',
          detail: isPaid ? 'Cuota marcada como pagada' : 'Vencimiento estimado',
          planId: plan.id,
          installmentId: null,
          installmentNumber: index + 1,
          transactionId: null,
          canPay: false,
          needsLinking: false,
        })
      }
    }
  })

  expenses.forEach((expense) => {
    if (linkedTransactionIds.has(String(expense.id))) return
    const date = parseDate(expense.fecha)
    if (!insideRange(date, monthStart, monthEnd)) return
    events.push({
      id: 'expense-' + expense.id,
      date: dateKey(date),
      title:
        expense.descripcion ||
        expense.concepto ||
        expense.nombre ||
        expense.categoria ||
        'Gasto registrado',
      amount: expense.monto,
      type: 'expense',
      status: 'paid',
      detail: expense.categoria || 'Gasto contabilizado',
      transactionId: expense.id,
      canPay: false,
      needsLinking: false,
    })
  })

  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  )
}
