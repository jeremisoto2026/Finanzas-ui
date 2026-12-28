import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, handleCors } from "../_shared/cors.ts";

const replyForOrigin = (origin: string) => (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin, "POST, OPTIONS"),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

const MAX_INSTALLMENTS = 600;

class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
const dateIsValid = (value: unknown) => {
  const date = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};
const cents = (value: unknown) => Math.round((Number(value || 0) + Number.EPSILON) * 100);

function validateMoneyValue(value: unknown, options: { allowZero?: boolean; allowNegative?: boolean } = {}) {
  const { allowZero = false, allowNegative = false } = options;
  if (typeof value !== "number" && typeof value !== "string") throw new HttpError("El importe debe ser un número válido.");
  if (typeof value === "string" && !value.trim()) throw new HttpError("El importe debe ser un número válido.");
  const amount = Number(value);
  const max = 999999999999.99;
  if (!Number.isFinite(amount) || (allowNegative ? amount < -max : allowZero ? amount < 0 : amount <= 0) || amount > max) {
    throw new HttpError("El importe está fuera del rango permitido.");
  }
  const valueCents = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(valueCents) || Math.abs(amount - valueCents / 100) > 0.000001) {
    throw new HttpError("El importe no puede tener más de dos decimales.");
  }
  return valueCents / 100;
}

const normalize = (value: unknown) => String(value || "").normalize("NFKC")
  .trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
const frequencyToDb = (value: unknown) => {
  const normalized = String(value ?? "mensual").trim().toLowerCase();
  const frequency = ({
    mensual: "monthly", mensualidad: "monthly", quincenal: "biweekly", semanal: "weekly",
    trimestral: "quarterly", anual: "yearly", annual: "yearly", monthly: "monthly",
    biweekly: "biweekly", weekly: "weekly", quarterly: "quarterly", yearly: "yearly",
    personalizado: "custom", custom: "custom",
  } as Record<string, string>)[normalized];
  if (!frequency) throw new HttpError("La frecuencia indicada no es válida.");
  return frequency;
};
const frequencyFromDb = (value: string) => ({
  monthly: "mensual", biweekly: "quincenal", weekly: "semanal",
  quarterly: "trimestral", yearly: "anual", custom: "personalizado",
}[value] || value || "mensual");
const dateOnly = (value: unknown) => value ? String(value).slice(0, 10) : null;

async function categoryId(db: any, _userId: string, label: unknown, direction = "expense") {
  const name = String(label || "").normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!name) return null;
  const { data, error } = await db.rpc("get_or_create_category", {
    p_name: name,
    p_direction: direction,
  });
  if (error) throw error;
  if (!data) throw new Error("No se pudo preparar la categoría del movimiento.");
  return data;
}
async function accountId(db: any, _userId: string, label: unknown) {
  const name = String(label || "").normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!name) return null;
  const { data, error } = await db.rpc("get_or_create_account", {
    p_name: name,
    p_opening_balance_date: new Date().toISOString().slice(0, 10),
  });
  if (error) throw error;
  if (!data) throw new Error("No se pudo preparar la cuenta del movimiento.");
  return data;
}
function mapBudget(row: any) {
  return { id: row.id, month: String(row.period_start).slice(0, 7),
    amount: Number(row.planned_amount || 0), category: row.categories?.name || "Otros", notes: row.notes || "" };
}
function mapFixed(row: any) {
  return { id: row.id, nombre: row.name, monto: Number(row.amount || 0), metodo: row.payment_method || "",
    categoria: row.categories?.name || "", frecuencia: frequencyFromDb(row.frequency),
    fechaInicio: dateOnly(row.next_due_on) || "", activo: row.status === "active",
    notificacion: Boolean(row.notification_enabled), notas: row.notes || "",
    montoVariable: row.amount_mode === "variable",
    comerciosRecordados: Array.isArray(row.merchant_patterns) ? row.merchant_patterns : [] };
}
function mapPlan(plan: any, items: any[]) {
  const history = items.slice().sort((a, b) => a.installment_number - b.installment_number).map((item) => ({
    installmentId: item.id, numero: item.installment_number, monto: Number(item.amount || 0),
    pagada: item.status === "paid", transactionId: item.transaction_id || null,
    fecha: dateOnly(item.due_on), fechaPago: dateOnly(item.paid_on),
    fechaPrecision: item.due_date_precision || "day", notas: item.notes || "",
  }));
  return { id: plan.id, concepto: plan.name, montoTotal: Number(plan.total_amount || 0),
    cuotasTotales: Number(plan.installments_total || history.length),
    cuotasPagadas: history.filter((item) => item.pagada).length,
    montoPrimeraCuota: history[0]?.monto || 0, montoUltimaCuota: history.at(-1)?.monto || 0,
    tipoCuotas: history.length > 1 && history[0].monto !== history.at(-1).monto ? "decrecientes" : "fijas",
    fechaInicio: dateOnly(plan.start_on) || "", fechaInicioPrecision: plan.start_date_precision || "day",
    notas: plan.notes || "", metodo: plan.payment_method || "", categoria: plan.categories?.name || "",
    frecuenciaPago: frequencyFromDb(plan.frequency), activo: plan.status === "active",
    precioContado: plan.cash_price ? Number(plan.cash_price) : null, historialCuotas: history };
}
async function readOnePlan(db: any, userId: string, planId: string) {
  const { data: plan, error } = await db.from("installment_plans")
    .select("id, name, total_amount, installments_total, start_on, frequency, status, payment_method, notes, start_date_precision, cash_price, categories(name)")
    .eq("id", planId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!plan) return null;
  const { data: items, error: itemsError } = await db.from("installments")
    .select("id, installment_number, amount, due_on, paid_on, status, transaction_id, notes, due_date_precision")
    .eq("user_id", userId).eq("plan_id", planId).order("installment_number", { ascending: true });
  if (itemsError) throw itemsError;
  return mapPlan(plan, items || []);
}
function makeInstallment(item: any, userId: string, planId: string, fallback: number) {
  const number = Number(item.numero ?? item.installment_number ?? fallback);
  const amount = Number(item.monto ?? item.amount);
  const dueOn = String(item.fecha ?? item.due_on ?? "").slice(0, 10);
  if (!Number.isInteger(number) || number < 1 || !Number.isFinite(amount) || amount <= 0 || !dateIsValid(dueOn)) {
    throw new HttpError("El calendario contiene una cuota incompleta o inválida.");
  }
  const paid = Boolean(item.pagada ?? item.status === "paid");
  const paidOn = paid ? String(item.fechaPago ?? item.paid_on ?? "").slice(0, 10) : null;
  if (paid && !dateIsValid(paidOn)) throw new HttpError("Cada cuota pagada debe incluir su fecha real de pago.");
  return { user_id: userId, plan_id: planId, installment_number: number, amount,
    due_on: dueOn, paid_on: paidOn, status: paid ? "paid" : "scheduled",
    due_date_precision: item.fechaPrecision || "day", notes: String(item.notas || "").trim() || null };
}

async function budgets(db: any, userId: string, method: string, body: any) {
  if (method === "POST" || method === "PATCH") {
    if (method === "PATCH" && !body.id) throw new HttpError("Falta el identificador del presupuesto.");
    const patch: any = {};
    if (method === "POST" || body.month !== undefined) {
      const match = /^\d{4}-(0[1-9]|1[0-2])$/.exec(String(body.month || "").trim());
      if (!match) throw new HttpError("Selecciona un mes válido.");
      patch.period_start = match[0] + "-01";
    }
    if (method === "POST" || body.amount !== undefined) {
      const amount = validateMoneyValue(body.amount, { allowZero: true });
      if (!Number.isFinite(amount) || amount < 0) throw new HttpError("El presupuesto debe ser igual o mayor que cero.");
      patch.planned_amount = amount;
    }
    if (method === "POST" || body.category !== undefined) patch.category_id = await categoryId(db, userId, body.category);
    if (method === "POST" || body.notes !== undefined) patch.notes = String(body.notes || "").trim() || null;
    if (method === "POST") {
      const { data, error } = await db.from("budgets").insert({ user_id: userId, ...patch })
        .select("id, period_start, planned_amount, notes, categories(name)").single();
      if (error?.code === "23505") {
        // A retried or repeated identical POST is idempotent: return the row that
        // the first request already created. A different budget still gets 409.
        const { data: existing, error: existingError } = await db.from("budgets")
          .select("id, period_start, planned_amount, notes, categories(name)")
          .eq("user_id", userId)
          .eq("category_id", patch.category_id)
          .eq("period_start", patch.period_start)
          .maybeSingle();
        if (existingError) throw existingError;
        if (existing &&
          cents(existing.planned_amount) === cents(patch.planned_amount) &&
          (existing.notes || null) === (patch.notes || null)) {
          return { status: 200, body: mapBudget(existing) };
        }
        throw new HttpError("Ya existe un presupuesto para esa categoría y ese mes. Edita el existente.", 409);
      }
      if (error) throw error;
      return { status: 201, body: mapBudget(data) };
    }
    if (!Object.keys(patch).length) throw new HttpError("No hay cambios para guardar.");
    const { data, error } = await db.from("budgets").update(patch).eq("id", body.id).eq("user_id", userId)
      .select("id, period_start, planned_amount, notes, categories(name)").maybeSingle();
    if (error?.code === "23505") throw new HttpError("Ya existe un presupuesto para esa categoría y ese mes.", 409);
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró el presupuesto.", 404);
    return { status: 200, body: mapBudget(data) };
  }
  if (method === "DELETE") {
    if (!body.id) throw new HttpError("Falta el identificador del presupuesto.");
    const { data, error } = await db.from("budgets").delete().eq("id", body.id).eq("user_id", userId)
      .select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró el presupuesto.", 404);
    return { status: 200, body: { success: true, id: body.id } };
  }
  throw new HttpError("Método no permitido.", 405);
}

async function fixedPayments(db: any, userId: string, method: string, body: any) {
  if (method === "POST" && body.action === "mark_paid") {
    if (!body.id || !body.accountId || !dateIsValid(body.paidOn) || !dateIsValid(body.periodKey)) {
      throw new HttpError("Selecciona la cuenta y la fecha real del pago.");
    }
    let paidAmount: number | null = null;
    if (body.amount !== undefined && body.amount !== null && body.amount !== "") {
      paidAmount = validateMoneyValue(body.amount);
      if (!Number.isFinite(paidAmount) || paidAmount <= 0) throw new HttpError("Indica un importe pagado mayor que cero.");
    }
    const { data, error } = await db.rpc("register_fixed_payment", {
      p_fixed_payment_id: body.id, p_account_id: body.accountId,
      p_paid_on: body.paidOn, p_period_key: body.periodKey,
      p_amount: paidAmount,
    });
    if (error) throw error;
    return { status: 200, body: { success: true, ...data } };
  }
  const validate = (partial: boolean) => {
    const patch: any = {};
    if (!partial || body.nombre !== undefined) {
      const name = String(body.nombre || "").trim();
      if (!name) throw new HttpError("Indica un nombre para el pago fijo.");
      patch.name = name;
    }
    if (!partial || body.monto !== undefined) {
      const amount = validateMoneyValue(body.monto);
      if (!Number.isFinite(amount) || amount <= 0) throw new HttpError("El importe debe ser mayor que cero.");
      patch.amount = amount;
    }
    if (body.frecuencia !== undefined) {
      const frequency = frequencyToDb(body.frecuencia);
      if (!["weekly", "biweekly", "monthly", "quarterly", "yearly", "custom"].includes(frequency)) {
        throw new HttpError("La frecuencia del pago no es válida.");
      }
      patch.frequency = frequency;
    }
    if (body.fechaInicio !== undefined) {
      const date = body.fechaInicio ? String(body.fechaInicio).slice(0, 10) : null;
      if (date && !dateIsValid(date)) throw new HttpError("La fecha del pago no es válida.");
      patch.next_due_on = date;
    }
    if (body.metodo !== undefined) patch.payment_method = String(body.metodo || "").trim() || null;
    if (body.notificacion !== undefined) patch.notification_enabled = Boolean(body.notificacion);
    if (body.notas !== undefined) patch.notes = String(body.notas || "").trim() || null;
    if (body.montoVariable !== undefined) {
      if (typeof body.montoVariable !== "boolean") throw new HttpError("El tipo de importe no es válido.");
      patch.amount_mode = body.montoVariable ? "variable" : "fixed";
    }
    if (body.comerciosRecordados !== undefined) {
      if (!Array.isArray(body.comerciosRecordados) || body.comerciosRecordados.length > 10 ||
        body.comerciosRecordados.some((item: unknown) => typeof item !== "string" || item.length > 80)) {
        throw new HttpError("La lista de comercios recordados no es válida.");
      }
      patch.merchant_patterns = body.comerciosRecordados;
    }
    return patch;
  };
  if (method === "POST") {
    const patch = validate(false);
    if (body.categoria) patch.category_id = await categoryId(db, userId, body.categoria);
    if (body.cuenta) patch.account_id = await accountId(db, userId, body.cuenta);
    const { data, error } = await db.from("fixed_payments").insert({ user_id: userId, ...patch, status: "active" })
      .select("id, name, amount, amount_mode, merchant_patterns, payment_method, frequency, next_due_on, status, notification_enabled, notes, categories(name), accounts(name)").single();
    if (error) throw error;
    return { status: 201, body: mapFixed(data) };
  }
  if (method === "PATCH") {
    if (!body.id) throw new HttpError("Falta el identificador del pago fijo.");
    const patch: any = {};
    if (body.activo !== undefined) {
      if (typeof body.activo !== "boolean") throw new HttpError("El estado activo no es válido.");
      patch.status = body.activo ? "active" : "paused";
    }
    Object.assign(patch, validate(true));
    if (body.categoria !== undefined) patch.category_id = await categoryId(db, userId, body.categoria);
    if (body.cuenta !== undefined) patch.account_id = body.cuenta ? await accountId(db, userId, body.cuenta) : null;
    if (!Object.keys(patch).length) throw new HttpError("No hay cambios para guardar.");
    const { data, error } = await db.from("fixed_payments").update(patch).eq("id", body.id).eq("user_id", userId)
      .select("id, name, amount, amount_mode, merchant_patterns, payment_method, frequency, next_due_on, status, notification_enabled, notes, categories(name), accounts(name)").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró el pago fijo.", 404);
    return { status: 200, body: mapFixed(data) };
  }
  if (method === "DELETE") {
    if (!body.id) throw new HttpError("Falta el identificador del pago.");
    const { data, error } = await db.from("fixed_payments").update({ status: "cancelled" })
      .eq("id", body.id).eq("user_id", userId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró el pago fijo.", 404);
    return { status: 200, body: { success: true, id: body.id } };
  }
  throw new HttpError("Método no permitido.", 405);
}

// Precio al contado opcional: vacío o null lo deja sin indicar.
function cashPriceFrom(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  return validateMoneyValue(value);
}

async function installmentPlans(db: any, userId: string, method: string, body: any) {
  if (method === "POST" && body.action === "pay_installment") {
    if (!body.installmentId || !body.planId) throw new HttpError("Falta el identificador del plan o de la cuota.");
    if (!body.existingTransactionId && (!body.accountId || !dateIsValid(body.paidOn))) {
      throw new HttpError("Selecciona la cuenta y la fecha real del pago.");
    }
    const { data, error } = await db.rpc("register_installment_payment", {
      p_installment_id: body.installmentId,
      p_account_id: body.accountId || null,
      p_paid_on: body.paidOn || null,
      p_existing_transaction_id: body.existingTransactionId || null,
    });
    if (error) throw error;
    const plan = await readOnePlan(db, userId, body.planId);
    if (!plan) throw new HttpError("No se encontró la compra a cuotas después de registrar el movimiento.", 404);
    return { status: 200, body: { success: true, plan, transactionId: data?.transactionId || null,
      alreadyRecorded: Boolean(data?.alreadyRecorded) } };
  }

  if (method === "POST") {
    const name = String(body.concepto || "").trim();
    const total = validateMoneyValue(body.montoTotal);
    const count = Number(body.cuotasTotales);
    const start = body.fechaInicio;
    if (!name || !Number.isFinite(total) || total <= 0 || !Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS || !dateIsValid(start)) {
      throw new HttpError("Revisa concepto, importe, número de cuotas y fecha de inicio.");
    }
    const history = Array.isArray(body.historialCuotas) ? body.historialCuotas : [];
    if (history.length !== count) throw new HttpError("El calendario debe contener exactamente el número de cuotas indicado.");
    const previewRows = history.map((item: any, index: number) => makeInstallment(item, userId, "pending", index + 1));
    if (previewRows.some((row: any, index: number) => row.installment_number !== index + 1)) throw new HttpError("El calendario debe numerar las cuotas consecutivamente.");
    if (previewRows.reduce((sum: number, row: any) => sum + cents(row.amount), 0) !== cents(total)) {
      throw new HttpError("La suma de las cuotas no coincide con el importe total.");
    }
    const frequency = frequencyToDb(body.frecuenciaPago);
    if (!["weekly", "biweekly", "monthly", "quarterly"].includes(frequency)) throw new HttpError("La frecuencia indicada no está admitida para planes de cuotas.");
    const { data: candidates, error: candidatesError } = await db.from("installment_plans")
      .select("id, name, status").eq("user_id", userId).eq("total_amount", total)
      .eq("installments_total", count).eq("start_on", String(start).slice(0, 10))
      .eq("frequency", frequency).limit(25);
    if (candidatesError) throw candidatesError;
    const duplicate = (candidates || []).find((item: any) => normalize(item.name) === normalize(name));
    if (duplicate) throw new HttpError(duplicate.status === "cancelled"
      ? "Ya existe un registro anterior de esta misma compra, aunque esté cancelado. Revisa el historial antes de crear otro."
      : "Ya existe una compra con el mismo concepto, importe, cuotas y fecha de inicio.", 409);

    const category = await categoryId(db, userId, body.categoria);
    const { data: plan, error: planError } = await db.from("installment_plans").insert({
      user_id: userId, name, total_amount: total, installments_total: count,
      start_on: String(start).slice(0, 10), frequency, status: "active", category_id: category,
      payment_method: body.metodo || null, notes: String(body.notas || "").trim() || null,
      start_date_precision: body.fechaInicioPrecision || "day",
      cash_price: cashPriceFrom(body.precioContado),
    }).select("id").single();
    if (planError) throw planError;
    try {
      const rows = history.map((item: any, index: number) => makeInstallment(item, userId, plan.id, index + 1));
      const { error } = await db.from("installments").insert(rows);
      if (error) throw error;
    } catch (error) {
      await db.from("installment_plans").delete().eq("id", plan.id).eq("user_id", userId);
      throw error;
    }
    const created = await readOnePlan(db, userId, plan.id);
    return { status: 201, body: created };
  }

  if (method === "PATCH") {
    if (!body.id) throw new HttpError("Falta el identificador del plan.");
    const { data: current, error: currentError } = await db.from("installment_plans")
      .select("id, name, total_amount, installments_total, start_on, frequency, status, payment_method, notes, category_id, start_date_precision")
      .eq("id", body.id).eq("user_id", userId).maybeSingle();
    if (currentError) throw currentError;
    if (!current) throw new HttpError("No se encontró la compra a cuotas.", 404);
    const patch: any = {};
    if (body.activo !== undefined) {
      if (typeof body.activo !== "boolean") throw new HttpError("El estado activo no es válido.");
      patch.status = body.activo ? "active" : "paused";
    }
    if (body.concepto !== undefined) {
      const name = String(body.concepto || "").trim();
      if (!name) throw new HttpError("El concepto no puede estar vacío.");
      patch.name = name;
    }
    if (body.montoTotal !== undefined) {
      const amount = validateMoneyValue(body.montoTotal);
      if (!Number.isFinite(amount) || amount <= 0) throw new HttpError("El importe total debe ser mayor que cero.");
      patch.total_amount = amount;
    }
    if (body.cuotasTotales !== undefined) {
      const n = Number(body.cuotasTotales);
      if (!Number.isInteger(n) || n < 1 || n > MAX_INSTALLMENTS) throw new HttpError("El número de cuotas no es válido (máximo " + MAX_INSTALLMENTS + ").");
      patch.installments_total = n;
    }
    if (body.fechaInicio !== undefined) {
      if (!dateIsValid(body.fechaInicio)) throw new HttpError("La fecha de inicio no es válida.");
      patch.start_on = body.fechaInicio;
    }
    if (body.frecuenciaPago !== undefined) {
      const frequency = frequencyToDb(body.frecuenciaPago);
      if (!["weekly", "biweekly", "monthly", "quarterly"].includes(frequency)) throw new HttpError("La frecuencia de cuotas no es válida.");
      patch.frequency = frequency;
    }
    if (body.categoria !== undefined) patch.category_id = await categoryId(db, userId, body.categoria);
    if (body.metodo !== undefined) patch.payment_method = String(body.metodo || "").trim() || null;
    if (body.notas !== undefined) patch.notes = String(body.notas || "").trim() || null;
    if (body.fechaInicioPrecision !== undefined) patch.start_date_precision = body.fechaInicioPrecision || "day";
    if (body.precioContado !== undefined) patch.cash_price = cashPriceFrom(body.precioContado);

    if (Array.isArray(body.historialCuotas)) {
      const { data: existing, error } = await db.from("installments").select("id, installment_number, amount, due_on, paid_on, status, transaction_id")
        .eq("user_id", userId).eq("plan_id", body.id).order("installment_number", { ascending: true });
      if (error) throw error;
      const rows = body.historialCuotas.map((item: any, index: number) => makeInstallment(item, userId, body.id, index + 1));
      const nextCount = Number(patch.installments_total ?? current.installments_total);
      const nextTotal = Number(patch.total_amount ?? current.total_amount);
      if (rows.length !== nextCount) throw new HttpError("El calendario debe contener exactamente el número de cuotas indicado.");
      if (rows.some((row: any, index: number) => row.installment_number !== index + 1)) throw new HttpError("El calendario debe numerar las cuotas consecutivamente.");
      if (rows.reduce((sum: number, row: any) => sum + cents(row.amount), 0) !== cents(nextTotal)) throw new HttpError("La suma de las cuotas no coincide con el importe total.");
      const oldRows = existing || [];
      const byNumber = new Map(oldRows.map((item: any) => [item.installment_number, item]));
      for (const row of rows) {
        const previous: any = byNumber.get(row.installment_number);
        if (previous && (previous.transaction_id || previous.status === "paid") && (
          cents(previous.amount) !== cents(row.amount) || dateOnly(previous.due_on) !== row.due_on ||
          previous.status !== row.status || dateOnly(previous.paid_on) !== row.paid_on
        )) throw new HttpError("La cuota " + row.installment_number + " ya está pagada o vinculada y no se puede alterar.", 409);
      }
      const requested = new Set(rows.map((row: any) => row.installment_number));
      const protectedRemoved = oldRows.find((item: any) => !requested.has(item.installment_number) && (item.status === "paid" || item.transaction_id));
      if (protectedRemoved) throw new HttpError("No puedes eliminar la cuota " + protectedRemoved.installment_number + " porque ya está pagada o vinculada.", 409);
      for (const row of rows) {
        const previous: any = byNumber.get(row.installment_number);
        const result = previous
          ? await db.from("installments").update(row).eq("id", previous.id).eq("user_id", userId).eq("plan_id", body.id)
          : await db.from("installments").insert(row);
        if (result.error) throw result.error;
      }
      const removeIds = oldRows.filter((item: any) => !requested.has(item.installment_number)).map((item: any) => item.id);
      if (removeIds.length) {
        const { error: removeError } = await db.from("installments").delete().eq("user_id", userId).eq("plan_id", body.id).in("id", removeIds);
        if (removeError) throw removeError;
      }
    }
    if (Object.keys(patch).length) {
      const { error } = await db.from("installment_plans").update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", body.id).eq("user_id", userId);
      if (error) throw error;
    }
    return { status: 200, body: await readOnePlan(db, userId, body.id) };
  }

  if (method === "DELETE") {
    if (!body.id) throw new HttpError("Falta el identificador del plan.");
    const { data, error } = await db.from("installment_plans").update({ status: "cancelled" })
      .eq("id", body.id).eq("user_id", userId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró la compra a cuotas.", 404);
    return { status: 200, body: { success: true, id: body.id } };
  }
  throw new HttpError("Método no permitido.", 405);
}


function mapReplenishment(row: any) {
  return { id: row.id, kind: row.item_kind, title: row.title, amount: Number(row.amount || 0),
    outstandingAmount: Number(row.outstanding_amount || 0), status: row.status,
    beneficiary: row.beneficiary || "", effectiveOn: row.effective_on || null,
    dueOn: row.due_on || null, notes: row.notes || "" };
}
async function replenishmentCategoryId(db: any, _userId: string) {
  const { data, error } = await db.rpc("get_or_create_category", {
    p_name: "Reposiciones",
    p_direction: "income",
  });
  if (error) throw error;
  if (!data) throw new Error("No se pudo preparar la categoría de reposiciones.");
  return data;
}
async function replenishments(db: any, userId: string, method: string, body: any) {
  const select = "id, item_kind, title, amount, outstanding_amount, status, beneficiary, effective_on, due_on, notes";
  if (method === "POST" && body.action === "settle") {
    if (!body.id || !body.accountId || !body.idempotencyKey) {
      throw new HttpError("Selecciona la reposición, la cuenta y confirma la operación.");
    }
    const amount = validateMoneyValue(body.amount);
    const occurredOn = String(body.occurredOn || "").slice(0, 10);
    if (!Number.isFinite(amount) || amount <= 0 || !dateIsValid(occurredOn)) {
      throw new HttpError("Indica un importe válido y la fecha en que recibiste el dinero.");
    }
    const category = await replenishmentCategoryId(db, userId);
    const { data: settlement, error: settlementError } = await db.rpc("register_replenishment", {
      p_item_id: body.id, p_account_id: body.accountId, p_amount: amount,
      p_occurred_on: occurredOn, p_idempotency_key: body.idempotencyKey, p_category_id: category,
    });
    if (settlementError) throw settlementError;
    const { data: updated, error: updateError } = await db.from("financial_items").select(select)
      .eq("id", body.id).eq("user_id", userId).eq("item_kind", "replenishment").single();
    if (updateError) throw updateError;
    return { status: 200, body: { success: true, item: mapReplenishment(updated),
      transactionId: settlement?.transactionId || null, alreadyRecorded: Boolean(settlement?.alreadyRecorded) } };
  }
  if (method === "POST" || method === "PATCH") {
    if (method === "PATCH" && !body.id) throw new HttpError("Falta el identificador de la reposición.");
    let current: any = null;
    if (method === "PATCH") {
      const { data, error } = await db.from("financial_items").select(select)
        .eq("id", body.id).eq("user_id", userId).eq("item_kind", "replenishment").maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró la reposición.", 404);
      current = data;
    }
    const title = body.title !== undefined ? String(body.title || "").trim() : current?.title;
    const amount = body.amount !== undefined ? validateMoneyValue(body.amount) : Number(current?.amount || 0);
    const outstanding = body.outstandingAmount !== undefined ? Number(body.outstandingAmount)
      : method === "POST" ? amount : Number(current?.outstanding_amount || 0);
    if (!title) throw new HttpError("Indica un concepto para la reposición.");
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError("El importe debe ser mayor que cero.");
    if (!Number.isFinite(outstanding) || outstanding < 0 || outstanding > amount) {
      throw new HttpError("El importe pendiente debe estar entre cero y el importe total.");
    }
    const status = outstanding === 0 ? "settled" : outstanding < amount ? "partially_settled" : "open";
    const patch: any = { title, amount, outstanding_amount: outstanding, status,
      beneficiary: body.beneficiary !== undefined ? String(body.beneficiary || "").trim() || null : (current?.beneficiary || null),
      due_on: body.dueOn !== undefined ? (body.dueOn || null) : (current?.due_on || null),
      notes: body.notes !== undefined ? String(body.notes || "").trim() || null : (current?.notes || null) };
    if (body.effectiveOn !== undefined) {
      if (body.effectiveOn && !dateIsValid(body.effectiveOn)) throw new HttpError("La fecha de la reposición no es válida.");
      patch.effective_on = body.effectiveOn || null;
    } else if (method === "POST") patch.effective_on = null;
    const query = method === "POST"
      ? db.from("financial_items").insert({ user_id: userId, item_kind: "replenishment", ...patch })
      : db.from("financial_items").update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", body.id).eq("user_id", userId).eq("item_kind", "replenishment");
    const { data, error } = await query.select(select).single();
    if (error) throw error;
    return { status: method === "POST" ? 201 : 200, body: mapReplenishment(data) };
  }
  if (method === "DELETE") {
    if (!body.id) throw new HttpError("Falta el identificador de la reposición.");
    const { data, error } = await db.from("financial_items").delete()
      .eq("id", body.id).eq("user_id", userId).eq("item_kind", "replenishment").select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró la reposición.", 404);
    return { status: 200, body: { success: true, id: body.id } };
  }
  throw new HttpError("Método no permitido.", 405);
}


function mapDebt(row: any) {
  return { id: row.id, direction: row.direction, personName: row.person_name,
    description: row.description || "", originalAmount: Number(row.original_amount || 0),
    outstandingAmount: Number(row.outstanding_amount || 0), dueOn: row.due_on || null, status: row.status, accountId: row.account_id || null };
}
async function debtCreationCategoryId(db: any, _userId: string, direction: string) {
  const receivable = direction === "receivable";
  const name = receivable ? "Préstamos concedidos" : "Préstamos recibidos";
  const targetDirection = receivable ? "expense" : "income";
  const { data, error } = await db.rpc("get_or_create_category", {
    p_name: name,
    p_direction: targetDirection,
  });
  if (error) throw error;
  if (!data) throw new Error("No se pudo preparar la categoría de la deuda.");
  return data;
}
async function debtCategoryId(db: any, _userId: string, direction: string) {
  const income = direction === "receivable";
  const name = income ? "Cobros de préstamos" : "Pago de deudas";
  const targetDirection = income ? "income" : "expense";
  const { data, error } = await db.rpc("get_or_create_category", {
    p_name: name,
    p_direction: targetDirection,
  });
  if (error) throw error;
  if (!data) throw new Error("No se pudo preparar la categoría del movimiento de deuda.");
  return data;
}
async function debts(db: any, userId: string, method: string, body: any) {
  const select = "id, direction, person_name, description, original_amount, outstanding_amount, due_on, status, account_id";
  if (method === "POST" && body.action === "settle") {
    if (!body.id || !body.accountId || !body.idempotencyKey) throw new HttpError("Selecciona deuda, cuenta y confirma la operación.");
    const amount = validateMoneyValue(body.amount);
    const occurredOn = String(body.occurredOn || "").slice(0, 10);
    if (!Number.isFinite(amount) || amount <= 0 || !dateIsValid(occurredOn)) throw new HttpError("Indica un importe válido y la fecha del movimiento.");
    const { data: current, error: readError } = await db.from("debts").select("id, direction")
      .eq("id", body.id).eq("user_id", userId).maybeSingle();
    if (readError) throw readError;
    if (!current) throw new HttpError("No se encontró la deuda seleccionada.", 404);
    const category = await debtCategoryId(db, userId, current.direction);
    const { data: settlement, error: settlementError } = await db.rpc("register_debt_settlement", {
      p_debt_id: body.id, p_account_id: body.accountId, p_amount: amount,
      p_occurred_on: occurredOn, p_idempotency_key: body.idempotencyKey, p_category_id: category,
    });
    if (settlementError) throw settlementError;
    const { data: updated, error: updateError } = await db.from("debts").select(select)
      .eq("id", body.id).eq("user_id", userId).single();
    if (updateError) throw updateError;
    return { status: 200, body: { success: true, debt: mapDebt(updated),
      transactionId: settlement?.transactionId || null, alreadyRecorded: Boolean(settlement?.alreadyRecorded) } };
  }
  if (method === "POST" && ["receivable", "payable"].includes(body.direction)) {
    const direction = body.direction;
    const isReceivable = direction === "receivable";
    if (!body.accountId || !body.idempotencyKey) {
      throw new HttpError(isReceivable
        ? "Selecciona la cuenta desde la que prestaste el dinero."
        : "Selecciona la cuenta donde recibiste el dinero.");
    }
    const amount = validateMoneyValue(body.amount ?? body.originalAmount);
    const outstanding = Number(body.outstandingAmount ?? amount);
    const occurredOn = String(body.occurredOn || "").slice(0, 10);
    const dueOn = body.dueOn ? String(body.dueOn).slice(0, 10) : null;
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(outstanding) || outstanding < 0 || outstanding > amount ||
        !dateIsValid(occurredOn) || (dueOn && !dateIsValid(dueOn))) {
      throw new HttpError("Revisa los importes y las fechas del préstamo.");
    }
    const category = await debtCreationCategoryId(db, userId, direction);
    const { data: created, error: createError } = await db.rpc("register_debt_creation", {
      p_direction: direction, p_person_name: String(body.personName || "").trim(),
      p_description: String(body.description || "").trim() || null,
      p_original_amount: amount, p_outstanding_amount: outstanding, p_due_on: dueOn,
      p_account_id: body.accountId, p_occurred_on: occurredOn,
      p_idempotency_key: body.idempotencyKey, p_category_id: category,
    });
    if (createError) throw createError;
    const { data: debt, error: readError } = await db.from("debts").select(select)
      .eq("id", created.debtId).eq("user_id", userId).single();
    if (readError) throw readError;
    return { status: 201, body: { ...mapDebt(debt), alreadyRecorded: Boolean(created.alreadyRecorded),
      transactionId: created.transactionId || null } };
  }

  if (method === "POST" || method === "PATCH") {
    if (method === "PATCH" && !body.id) throw new HttpError("Falta el identificador de la deuda.");
    let current: any = null;
    if (method === "PATCH") {
      const { data, error } = await db.from("debts").select("id, original_amount, outstanding_amount, direction, status")
        .eq("id", body.id).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró la deuda.", 404);
      current = data;
    }
    const patch: any = {};
    if (method === "POST" || body.personName !== undefined) {
      const personName = String(body.personName || "").trim();
      if (!personName) throw new HttpError("Indica una persona.");
      patch.person_name = personName;
    }
    if (method === "POST" || body.direction !== undefined) {
      if (!["receivable", "payable"].includes(body.direction)) throw new HttpError("Tipo de deuda no válido.");
      patch.direction = body.direction;
    }
    if (body.description !== undefined || method === "POST") patch.description = String(body.description || "").trim() || null;
    if (body.dueOn !== undefined) {
      const dueOn = body.dueOn ? String(body.dueOn).slice(0, 10) : null;
      if (dueOn && !dateIsValid(dueOn)) throw new HttpError("La fecha de vencimiento no es válida.");
      patch.due_on = dueOn;
    }
    if (method === "POST" || body.amount !== undefined || body.originalAmount !== undefined) {
      const amount = validateMoneyValue(body.amount ?? body.originalAmount);
      if (!Number.isFinite(amount) || amount <= 0) throw new HttpError("El importe original debe ser mayor que cero.");
      patch.original_amount = amount;
    }
    if (body.outstandingAmount !== undefined) {
      const outstanding = Number(body.outstandingAmount);
      if (!Number.isFinite(outstanding) || outstanding < 0) throw new HttpError("El saldo pendiente no puede ser negativo.");
      patch.outstanding_amount = outstanding;
    } else if (method === "POST") patch.outstanding_amount = patch.original_amount;
    const resultingOriginal = Number(patch.original_amount ?? current?.original_amount ?? 0);
    const resultingOutstanding = Number(patch.outstanding_amount ?? current?.outstanding_amount ?? 0);
    if (resultingOutstanding > resultingOriginal) throw new HttpError("El importe pendiente no puede superar el importe original.");
    if (body.status !== undefined) {
      if (!["open", "partially_settled", "settled", "written_off"].includes(body.status)) throw new HttpError("Estado de deuda no válido.");
      patch.status = body.status;
    } else if (patch.outstanding_amount !== undefined || method === "POST") {
      patch.status = resultingOutstanding === 0 ? "settled" : resultingOutstanding < resultingOriginal ? "partially_settled" : "open";
    }
    const query = method === "POST"
      ? db.from("debts").insert({ user_id: userId, ...patch })
      : db.from("debts").update(patch).eq("id", body.id).eq("user_id", userId);
    const { data, error } = await query.select(select).single();
    if (error) throw error;
    return { status: method === "POST" ? 201 : 200, body: mapDebt(data) };
  }
  if (method === "DELETE") {
    if (!body.id) throw new HttpError("Falta el identificador de la deuda.");
    const { data, error } = await db.from("debts").delete().eq("id", body.id)
      .eq("user_id", userId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError("No se encontró la deuda.", 404);
    return { status: 200, body: { success: true, id: body.id } };
  }
  throw new HttpError("Método no permitido.", 405);
}


function mapTransaction(row: any) {
  return {
    id: row.id, concepto: row.description || "", monto: Number(row.amount || 0),
    fecha: dateOnly(row.occurred_on), categoria: row.categories?.name || "",
    metodo: row.payment_method || "", cuenta: row.accounts?.name || "",
    cuentaId: row.account_id || null, etiquetas: Array.isArray(row.tags) ? row.tags : [],
    origen: "normal",
  };
}
// Etiquetas (#viaje): las mismas reglas que la restricción de la base de datos.
const TAG_PATTERN = /^[a-z0-9ñáéíóúü][a-z0-9ñáéíóúü_-]{0,39}$/;
function parseTags(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HttpError("Las etiquetas deben ser una lista.");
  const tags: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") throw new HttpError("Las etiquetas deben ser textos.");
    const tag = item.normalize("NFC").trim().replace(/^#+/, "").toLocaleLowerCase("es");
    if (!TAG_PATTERN.test(tag)) {
      throw new HttpError(`La etiqueta «${tag.slice(0, 40)}» no es válida: usa letras, números y guiones (máximo 40).`);
    }
    if (!tags.includes(tag)) tags.push(tag);
  }
  if (tags.length > 10) throw new HttpError("Las etiquetas no pueden ser más de 10.");
  return tags;
}
async function transactions(db: any, userId: string, method: string, body: any, kind: "expense" | "income") {
  const select = "id, account_id, amount, occurred_on, description, payment_method, tags, categories(name), accounts(name)";
  if (method === "POST") {
    const tags = parseTags(body.etiquetas);
    const description = String(body.concepto || "").trim();
    const amount = validateMoneyValue(body.monto);
    const occurredOn = String(body.fecha || "").slice(0, 10);
    const categoryName = String(body.categoria || "").normalize("NFKC").trim().replace(/\\s+/g, " ") || (kind === "income" ? "Otros ingresos" : "Otros gastos");
    const accountIdValue = String(body.cuentaId || "").trim();
    const paymentMethod = String(body.metodo || "").trim() || null;
    const idempotencyKey = String(body.idempotencyKey || "").trim() || null;
    if (!description || description.length > 180 || !Number.isFinite(amount) || amount <= 0 ||
        amount > 999999999999.99 || !dateIsValid(occurredOn) || !accountIdValue || accountIdValue.length > 128 ||
        categoryName.length > 80 || paymentMethod && paymentMethod.length > 80 ||
        idempotencyKey && (idempotencyKey.length > 128 || !/^[\p{L}\p{N}._:-]+$/u.test(idempotencyKey))) {
      throw new HttpError("Revisa el concepto, el importe, la fecha, la categoría y la cuenta del movimiento.");
    }
    if (idempotencyKey) {
      const { data: existing, error } = await db.from("transactions").select(select)
        .eq("user_id", userId).eq("idempotency_key", idempotencyKey).eq("kind", kind)
        .eq("status", "posted").maybeSingle();
      if (error) throw error;
      if (existing) return { status: 200, body: mapTransaction(existing) };
    }
    const { data: account, error: accountError } = await db.from("accounts")
      .select("id, is_active").eq("user_id", userId).eq("id", accountIdValue).maybeSingle();
    if (accountError) throw accountError;
    if (!account) throw new HttpError("La cuenta seleccionada no existe o no pertenece a tu usuario.", 400);
    if (account.is_active === false) throw new HttpError("La cuenta está desactivada. Selecciona una cuenta activa.", 409);
    const resolvedCategoryId = await categoryId(db, userId, categoryName, kind);
    const { data, error } = await db.from("transactions").insert({
      user_id: userId, account_id: account.id, category_id: resolvedCategoryId,
      kind, status: "posted", amount, occurred_on: occurredOn, description,
      payment_method: paymentMethod, tags, idempotency_key: idempotencyKey,
    }).select(select).single();
    if (error?.code === "23505" && idempotencyKey) {
      const { data: replay, error: replayError } = await db.from("transactions").select(select)
        .eq("user_id", userId).eq("idempotency_key", idempotencyKey).eq("kind", kind).single();
      if (replayError) throw replayError;
      return { status: 200, body: mapTransaction(replay) };
    }
    if (error) throw error;
    return { status: 201, body: mapTransaction(data) };
  }
  if (method === "PATCH") {
    const id = String(body.id || "").trim();
    if (!id || id.length > 128) throw new HttpError("Falta un identificador válido del movimiento.");
    if (kind === "expense") {
      const { data: linked, error: linkedError } = await db.from("installments").select("id")
        .eq("user_id", userId).eq("transaction_id", id).limit(1).maybeSingle();
      if (linkedError) throw linkedError;
      if (linked) throw new HttpError("Este gasto está vinculado a una cuota. Para mantener el saldo y el calendario sincronizados, edítalo desde Gestión financiera.", 409);
    }
    const patch: any = {};
    if (body.concepto !== undefined) {
      const value = String(body.concepto || "").trim();
      if (!value || value.length > 180) throw new HttpError("El concepto no es válido.");
      patch.description = value;
    }
    if (body.monto !== undefined) {
      const value = validateMoneyValue(body.monto);
      if (!Number.isFinite(value) || value <= 0 || value > 999999999999.99) throw new HttpError("El importe debe ser mayor que cero y válido.");
      patch.amount = value;
    }
    if (body.fecha !== undefined) {
      if (!dateIsValid(body.fecha)) throw new HttpError("La fecha del movimiento no es válida.");
      patch.occurred_on = String(body.fecha).slice(0, 10);
    }
    if (body.categoria !== undefined) {
      const value = String(body.categoria || "").trim();
      if (!value || value.length > 80) throw new HttpError("La categoría no es válida.");
      patch.category_id = await categoryId(db, userId, value, kind);
    }
    if (body.cuentaId !== undefined) {
      const accountIdValue = String(body.cuentaId || "").trim();
      if (!accountIdValue || accountIdValue.length > 128) throw new HttpError("Selecciona una cuenta válida.");
      const { data: account, error } = await db.from("accounts").select("id, is_active")
        .eq("user_id", userId).eq("id", accountIdValue).maybeSingle();
      if (error) throw error;
      if (!account) throw new HttpError("La cuenta seleccionada no existe o no pertenece a tu usuario.");
      if (account.is_active === false) throw new HttpError("La cuenta está desactivada. Selecciona una cuenta activa.", 409);
      patch.account_id = account.id;
    }
    if (body.metodo !== undefined) {
      const value = String(body.metodo || "").trim();
      if (value.length > 80) throw new HttpError("El método de pago no es válido.");
      patch.payment_method = value || null;
    }
    if (body.etiquetas !== undefined) patch.tags = parseTags(body.etiquetas);
    if (!Object.keys(patch).length) throw new HttpError("No hay cambios para guardar.");
    const { data, error } = await db.from("transactions").update(patch).eq("id", id)
      .eq("user_id", userId).eq("kind", kind).eq("status", "posted")
      .select(select).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(kind === "income" ? "No se encontró el ingreso." : "No se encontró el gasto.", 404);
    return { status: 200, body: mapTransaction(data) };
  }
  if (method === "DELETE") {
    const id = String(body.id || "").trim();
    if (!id) throw new HttpError("Falta el identificador del movimiento.");
    if (kind === "expense") {
      const { data: linked, error: linkedError } = await db.from("installments").select("id")
        .eq("user_id", userId).eq("transaction_id", id).limit(1).maybeSingle();
      if (linkedError) throw linkedError;
      if (linked) throw new HttpError("Este gasto está vinculado a una cuota. Anula o corrige el pago desde Gestión financiera para no dejar una cuota pagada sin su movimiento.", 409);
    }
    const { data, error } = await db.from("transactions").update({ status: "void" }).eq("id", id)
      .eq("user_id", userId).eq("kind", kind).eq("status", "posted").select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(kind === "income" ? "No se encontró el ingreso." : "No se encontró el gasto.", 404);
    return { status: 200, body: { success: true, id } };
  }
  throw new HttpError("Método no permitido.", 405);
}


async function reservations(db: any, userId: string, method: string, body: any) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const select = "id, account_id, name, amount, status, reserved_on, notes";
  if (method === "POST" || method === "PATCH") {
    const isUpdate = method === "PATCH";
    let current: any = null;
    if (isUpdate) {
      const id = String(body.id || "").trim();
      if (!id || id.length > 128) throw new HttpError("Falta un identificador válido de la reserva.");
      const { data, error } = await db.from("reservations").select(select)
        .eq("user_id", userId).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró esa reserva.", 404);
      if (data.status === "consumed") throw new HttpError("Esta reserva está utilizada y protegida en el historial.", 409);
      current = data;
    }
    const name = body.name !== undefined ? String(body.name || "").trim() : current?.name;
    const amount = body.amount !== undefined ? validateMoneyValue(body.amount) : Number(current?.amount || 0);
    const accountIdValue = body.accountId !== undefined ? String(body.accountId || "").trim() : current?.account_id;
    if (!accountIdValue || String(accountIdValue).length > 128) throw new HttpError("Selecciona una cuenta válida.");
    const reservedOn = body.reservedOn !== undefined ? String(body.reservedOn || "").slice(0, 10) : (current?.reserved_on || today);
    const notes = body.notes !== undefined ? String(body.notes || "").trim() || null : (current?.notes || null);
    const status = body.status !== undefined ? body.status : (current?.status || "active");
    if (!name || name.length > 120) throw new HttpError("Escribe un concepto válido para la reserva.");
    if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999999.99) throw new HttpError("El importe de la reserva debe ser mayor que cero y válido.");
    if (!dateIsValid(reservedOn)) throw new HttpError("La fecha de la reserva no es válida.");
    if (!["active", "released"].includes(status)) throw new HttpError("El estado de la reserva no es válido.");
    if (notes && notes.length > 1000) throw new HttpError("Las notas de la reserva son demasiado largas.");
    const { data: account, error: accountError } = await db.from("accounts")
      .select("id, name, currency_code, is_active").eq("user_id", userId).eq("id", accountIdValue).maybeSingle();
    if (accountError) throw accountError;
    if (!account) throw new HttpError("Selecciona una cuenta válida de tu espacio financiero.");
    if (status === "active" && account.is_active === false) throw new HttpError("No puedes reservar dinero en una cuenta desactivada.", 409);
    const { data: savedRow, error: saveError } = await db.rpc("save_reservation", {
      p_reservation_id: isUpdate ? current.id : null, p_account_id: account.id, p_name: name,
      p_amount: amount, p_status: status, p_reserved_on: reservedOn, p_notes: notes,
    });
    if (saveError) {
      if (String(saveError.message || "").startsWith("Saldo insuficiente:")) throw new HttpError(saveError.message, 409);
      if (String(saveError.message || "").includes("No se encontró esa reserva.")) throw new HttpError("No se encontró esa reserva.", 404);
      if (String(saveError.message || "").includes("cuenta desactivada")) throw new HttpError(saveError.message, 409);
      throw saveError;
    }
    const saved = Array.isArray(savedRow) ? savedRow[0] : savedRow;
    if (!saved) throw new Error("La base de datos no devolvió la reserva guardada.");
    return { status: isUpdate ? 200 : 201, body: {
      id: saved.id, accountId: saved.account_id, accountName: account.name,
      currencyCode: String(account.currency_code || "EUR").trim(), accountIsActive: account.is_active !== false,
      name: saved.name, amount: Number(saved.amount || 0), status: saved.status,
      reservedOn: saved.reserved_on, notes: saved.notes || "",
    }};
  }
  if (method === "DELETE") {
    const id = String(body.id || "").trim();
    if (!id || id.length > 128) throw new HttpError("Falta un identificador válido de la reserva.");
    const { data, error } = await db.from("reservations").delete().eq("user_id", userId)
      .eq("id", id).neq("status", "consumed").select("id").maybeSingle();
    if (error) throw error;
    if (!data) {
      const { data: existing, error: lookupError } = await db.from("reservations")
        .select("id, status").eq("user_id", userId).eq("id", id).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing?.status === "consumed") throw new HttpError("Esta reserva figura como utilizada y se conserva en el historial. No se puede eliminar.", 409);
      throw new HttpError("No se encontró esa reserva.", 404);
    }
    return { status: 200, body: { success: true, id }};
  }
  throw new HttpError("Método no permitido.", 405);
}


// Mensajes que las funciones de transferencias de la base de datos escriben para
// el usuario. Solo estos se le muestran tal cual; cualquier otro error sigue siendo
// genérico para no filtrar detalles internos.
const TRANSFER_USER_ERRORS = new Set([
  "Selecciona dos cuentas diferentes.",
  "El importe debe ser mayor que cero y válido.",
  "La fecha de la transferencia no es válida.",
  "No se recibió una clave de operación válida. Vuelve a intentarlo.",
  "La clave de esta transferencia ya se utilizó con otros datos.",
  "La cuenta de origen no existe o no te pertenece.",
  "La cuenta de destino no existe o no te pertenece.",
  "Las dos cuentas deben estar activas.",
  "Por ahora solo se permiten transferencias entre cuentas de la misma moneda.",
  "Saldo disponible insuficiente en la cuenta de origen.",
  "No se encontró la transferencia.",
  "La transferencia no tiene sus dos movimientos contabilizados; no se puede anular automáticamente.",
]);
function transferError(error: { code?: string; message?: string }) {
  if (error?.code === "P0001" && TRANSFER_USER_ERRORS.has(String(error.message || ""))) {
    return new HttpError(String(error.message), 400);
  }
  return error;
}

async function transfers(db: any, userId: string, method: string, body: any) {
  if (method === "POST") {
    const fromAccountId = String(body.fromAccountId || "").trim();
    const toAccountId = String(body.toAccountId || "").trim();
    const amount = validateMoneyValue(body.amount);
    const occurredOn = String(body.date || "").slice(0, 10);
    const description = String(body.description || "").trim() || null;
    const idempotencyKey = String(body.idempotencyKey || "").trim();
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (!fromAccountId || fromAccountId.length > 128 || !toAccountId || toAccountId.length > 128 || fromAccountId === toAccountId ||
        !Number.isFinite(amount) || amount <= 0 || amount > 999999999999.99 ||
        !dateIsValid(occurredOn) || occurredOn > today || !idempotencyKey || idempotencyKey.length > 128 || !/^[\p{L}\p{N}._:-]+$/u.test(idempotencyKey) ||
        description && description.length > 180) {
      throw new HttpError("Indica dos cuentas distintas, un importe positivo, una fecha válida y una clave de operación.");
    }
    const { data, error } = await db.rpc("create_account_transfer", {
      p_from_account_id: fromAccountId, p_to_account_id: toAccountId,
      p_amount: amount, p_occurred_on: occurredOn,
      p_description: description, p_idempotency_key: idempotencyKey,
    });
    if (error) throw transferError(error);
    return { status: 201, body: data };
  }
  if (method === "DELETE") {
    const id = String(body.id || "").trim();
    if (!id || id.length > 128) throw new HttpError("Falta un identificador válido de la transferencia.");
    const { data, error } = await db.rpc("cancel_account_transfer", { p_transfer_id: id });
    if (error) throw transferError(error);
    return { status: 200, body: { success: true, transfer: data } };
  }
  throw new HttpError("Método no permitido.", 405);
}


// Mensajes que las funciones de inversiones y compraventa escriben para el usuario.
const PORTFOLIO_USER_ERRORS = new Set([
  "Indica si metes o sacas dinero.",
  "El importe debe ser mayor que cero y válido.",
  "Indica la fecha del movimiento.",
  "No se pudo validar la operación. Vuelve a intentarlo.",
  "La clave de esta operación ya se utilizó con otros datos.",
  "No se encontró la inversión.",
  "No se encontró el movimiento.",
  "La cuenta seleccionada no está disponible.",
  "Por ahora solo se pueden usar cuentas en euros.",
  "Escribe qué compraste.",
  "El precio de compra debe ser mayor que cero y válido.",
  "El precio al que quieres venderlo no es válido.",
  "Indica la fecha de compra.",
  "El precio de venta debe ser mayor que cero y válido.",
  "Indica la fecha de venta.",
  "No se encontró el artículo.",
  "Este artículo ya está vendido. Deshaz la venta si quieres cambiarla.",
  "La fecha de venta no puede ser anterior a la de compra.",
  "Este artículo no está vendido.",
]);
function portfolioError(error: { code?: string; message?: string }) {
  if (error?.code === "P0001" && PORTFOLIO_USER_ERRORS.has(String(error.message || ""))) {
    return new HttpError(String(error.message), 400);
  }
  return error;
}
const INVESTMENT_KINDS = ["fund", "stock", "etf", "crypto", "deposit", "pension", "other"];
const idOf = (value: unknown, message: string) => {
  const id = String(value || "").trim();
  if (!id || id.length > 128) throw new HttpError(message);
  return id;
};
const keyOf = (value: unknown) => {
  const key = String(value || "").trim();
  if (key.length < 8 || key.length > 128 || !/^[\p{L}\p{N}._:-]+$/u.test(key)) {
    throw new HttpError("No se pudo validar la operación. Vuelve a intentarlo.");
  }
  return key;
};
const optionalAccount = (value: unknown) => {
  const id = String(value || "").trim();
  if (id.length > 128) throw new HttpError("Selecciona una cuenta válida.");
  return id || null;
};
const optionalNotes = (value: unknown) => {
  const notes = String(value || "").trim();
  if (notes.length > 1000) throw new HttpError("Las notas son demasiado largas.");
  return notes || null;
};
const requiredName = (value: unknown, message: string) => {
  const name = String(value || "").trim();
  if (!name || name.length > 120) throw new HttpError(message);
  return name;
};
const requiredDate = (value: unknown, message: string) => {
  const date = String(value || "").slice(0, 10);
  if (!dateIsValid(date)) throw new HttpError(message);
  return date;
};

async function portfolio(db: any, userId: string, method: string, body: any) {
  const resource = String(body.resource || "");
  if (resource === "investments") {
    if (method === "POST" || method === "PATCH") {
      const patch: any = {};
      if (method === "POST" || body.name !== undefined) patch.name = requiredName(body.name, "Escribe el nombre de la inversión.");
      if (method === "POST" || body.kind !== undefined) {
        const kind = String(body.kind || "fund");
        if (!INVESTMENT_KINDS.includes(kind)) throw new HttpError("Selecciona un tipo de inversión válido.");
        patch.kind = kind;
      }
      if (body.currentValue !== undefined) {
        patch.current_value = validateMoneyValue(body.currentValue, { allowZero: true });
        patch.value_updated_on = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      }
      if (body.notes !== undefined) patch.notes = optionalNotes(body.notes);
      if (body.status !== undefined) {
        if (!["active", "closed"].includes(body.status)) throw new HttpError("El estado de la inversión no es válido.");
        patch.status = body.status;
      }
      if (method === "POST") {
        const { data, error } = await db.from("investments").insert({ user_id: userId, ...patch }).select("id").single();
        if (error) throw error;
        return { status: 201, body: { id: data.id } };
      }
      const id = idOf(body.id, "Falta el identificador de la inversión.");
      if (!Object.keys(patch).length) throw new HttpError("No hay cambios para guardar.");
      const { data, error } = await db.from("investments").update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id).eq("user_id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró la inversión.", 404);
      return { status: 200, body: { id: data.id } };
    }
    if (method === "DELETE") {
      const id = idOf(body.id, "Falta el identificador de la inversión.");
      const { data, error } = await db.from("investments").delete().eq("id", id).eq("user_id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró la inversión.", 404);
      return { status: 200, body: { success: true, id } };
    }
  }
  if (resource === "investment-movements") {
    if (method === "POST") {
      const kind = String(body.kind || "");
      if (!["contribution", "withdrawal"].includes(kind)) throw new HttpError("Indica si metes o sacas dinero.");
      const { data, error } = await db.rpc("register_investment_movement", {
        p_investment_id: idOf(body.investmentId, "Selecciona la inversión."),
        p_kind: kind,
        p_amount: validateMoneyValue(body.amount),
        p_occurred_on: requiredDate(body.occurredOn, "Indica la fecha del movimiento."),
        p_account_id: optionalAccount(body.accountId),
        p_idempotency_key: keyOf(body.idempotencyKey),
      });
      if (error) throw portfolioError(error);
      return { status: data?.alreadyRecorded ? 200 : 201, body: data };
    }
    if (method === "DELETE") {
      const { data, error } = await db.rpc("delete_investment_movement", {
        p_movement_id: idOf(body.id, "Falta el identificador del movimiento."),
      });
      if (error) throw portfolioError(error);
      return { status: 200, body: data };
    }
  }
  if (resource === "resale") {
    if (method === "POST" && body.action === "sell") {
      const { data, error } = await db.rpc("sell_resale_item", {
        p_item_id: idOf(body.id, "Falta el identificador del artículo."),
        p_sale_price: validateMoneyValue(body.salePrice),
        p_sold_on: requiredDate(body.soldOn, "Indica la fecha de venta."),
        p_account_id: optionalAccount(body.accountId),
      });
      if (error) throw portfolioError(error);
      return { status: 200, body: data };
    }
    if (method === "POST" && body.action === "undo_sale") {
      const { data, error } = await db.rpc("undo_resale_sale", {
        p_item_id: idOf(body.id, "Falta el identificador del artículo."),
      });
      if (error) throw portfolioError(error);
      return { status: 200, body: data };
    }
    if (method === "POST") {
      const expected = body.expectedPrice === undefined || body.expectedPrice === null || body.expectedPrice === ""
        ? null : validateMoneyValue(body.expectedPrice);
      const { data, error } = await db.rpc("create_resale_item", {
        p_name: requiredName(body.name, "Escribe qué compraste."),
        p_purchase_price: validateMoneyValue(body.purchasePrice),
        p_purchased_on: requiredDate(body.purchasedOn, "Indica la fecha de compra."),
        p_account_id: optionalAccount(body.accountId),
        p_expected_price: expected,
        p_notes: optionalNotes(body.notes),
        p_idempotency_key: keyOf(body.idempotencyKey),
      });
      if (error) throw portfolioError(error);
      return { status: data?.alreadyRecorded ? 200 : 201, body: data };
    }
    if (method === "PATCH") {
      const id = idOf(body.id, "Falta el identificador del artículo.");
      const patch: any = {};
      if (body.name !== undefined) patch.name = requiredName(body.name, "Escribe qué compraste.");
      if (body.expectedPrice !== undefined) {
        patch.expected_price = body.expectedPrice === null || body.expectedPrice === "" ? null : validateMoneyValue(body.expectedPrice);
      }
      if (body.notes !== undefined) patch.notes = optionalNotes(body.notes);
      if (!Object.keys(patch).length) throw new HttpError("No hay cambios para guardar.");
      const { data, error } = await db.from("resale_items").update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id).eq("user_id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró el artículo.", 404);
      return { status: 200, body: { id: data.id } };
    }
    if (method === "DELETE") {
      const id = idOf(body.id, "Falta el identificador del artículo.");
      const { data, error } = await db.from("resale_items").delete().eq("id", id).eq("user_id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new HttpError("No se encontró el artículo.", 404);
      return { status: 200, body: { success: true, id } };
    }
  }
  if (!["investments", "investment-movements", "resale"].includes(resource)) {
    throw new HttpError("Operación de patrimonio no válida.", 404);
  }
  throw new HttpError("Método no permitido.", 405);
}


async function fetchAllRows(queryFactory: () => any) {
  const rows: any[] = [];
  const pageSize = 1000;
  for (let page = 0; page < 1000; page += 1) {
    const from = page * pageSize;
    const { data, error } = await queryFactory().range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  throw new HttpError("La consulta supera el límite de seguridad. Reduce el volumen de datos.", 413);
}
function mapAccount(account: any, ledger: any[], today: string) {
  const openingDate = account.opening_balance_date || "0001-01-01";
  const movements = (ledger || []).filter((item) => item.occurred_on >= openingDate && item.occurred_on <= today);
  let balance = Number(account.opening_balance || 0);
  for (const transaction of movements) {
    const amount = Number(transaction.amount || 0);
    if (transaction.kind === "income" || transaction.kind === "transfer_in") balance += amount;
    if (transaction.kind === "expense" || transaction.kind === "transfer_out") balance -= amount;
  }
  return {
    id: account.id, name: account.name, institution: account.institution || "",
    accountType: account.account_type || "bank", currencyCode: String(account.currency_code || "EUR").trim(),
    balance: Math.round((balance + Number.EPSILON) * 100) / 100,
    openingBalance: Math.round((Number(account.opening_balance || 0) + Number.EPSILON) * 100) / 100,
    openingBalanceDate: account.opening_balance_date || null,
    lastMovementOn: movements.reduce<string | null>((latest, item) => !latest || item.occurred_on > latest ? item.occurred_on : latest, null),
    isActive: account.is_active !== false,
  };
}
async function accountOperations(db: any, userId: string, method: string, body: any) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const types = ["bank", "cash", "debit_card", "credit_card", "digital_wallet", "savings", "other"];
  const select = "id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active";
  if (method === "POST") {
    const name = String(body.name || "").trim();
    const institution = String(body.institution || "").trim() || null;
    const accountType = String(body.accountType || "bank");
    const currencyCode = String(body.currencyCode || "EUR").trim().toUpperCase();
    const openingBalance = validateMoneyValue(body.openingBalance ?? 0, { allowZero: true, allowNegative: true });
    const openingBalanceDate = String(body.openingBalanceDate || today).slice(0, 10);
    if (!name || name.length > 120) throw new HttpError("Escribe un nombre válido para la cuenta.");
    if (!types.includes(accountType)) throw new HttpError("Selecciona un tipo de cuenta válido.");
    if (!/^[A-Z]{3}$/.test(currencyCode)) throw new HttpError("La moneda debe ser un código de tres letras, por ejemplo EUR.");
    if (!Number.isFinite(openingBalance) || Math.abs(openingBalance) > 999999999999.99 || !dateIsValid(openingBalanceDate)) {
      throw new HttpError("El saldo o la fecha inicial de la cuenta no son válidos.");
    }
    const { data, error } = await db.from("accounts").insert({
      user_id: userId, name, institution, account_type: accountType, currency_code: currencyCode,
      opening_balance: openingBalance, opening_balance_date: openingBalanceDate, is_active: true,
    }).select(select).single();
    if (error?.code === "23505") throw new HttpError("Ya tienes una cuenta con ese nombre. Usa otro nombre para distinguirla.", 409);
    if (error) throw error;
    return { status: 201, body: mapAccount(data, [], today) };
  }
  const accountIdValue = String(body.accountId || body.id || "").trim();
  if (!accountIdValue || accountIdValue.length > 128) throw new HttpError("Falta seleccionar la cuenta.");
  const { data: account, error: accountError } = await db.from("accounts").select(select)
    .eq("user_id", userId).eq("id", accountIdValue).maybeSingle();
  if (accountError) throw accountError;
  if (!account) throw new HttpError("No se encontró esa cuenta en tu espacio financiero.", 404);
  if (method === "DELETE") {
    if (Math.round((Number(account.opening_balance || 0) + Number.EPSILON) * 100) !== 0) {
      throw new HttpError("No se puede eliminar una cuenta que conserva un saldo inicial distinto de cero. Ajusta primero su saldo a cero o desactívala.", 409);
    }
    const { data, error } = await db.from("accounts").delete().eq("user_id", userId).eq("id", account.id).select("id").maybeSingle();
    if (error?.code === "23503") throw new HttpError("No se puede eliminar esta cuenta porque tiene movimientos o registros asociados. Desactívala para conservar todo su historial.", 409);
    if (error) throw error;
    if (!data) throw new HttpError("La cuenta ya no existe o no se pudo eliminar.", 404);
    return { status: 200, body: { success: true, id: data.id } };
  }
  const patch: any = {};
  if (body.name !== undefined) {
    const value = String(body.name || "").trim();
    if (!value || value.length > 120) throw new HttpError("El nombre de la cuenta no puede quedar vacío.");
    patch.name = value;
  }
  if (body.institution !== undefined) {
    const value = String(body.institution || "").trim();
    if (value.length > 120) throw new HttpError("La entidad bancaria no es válida.");
    patch.institution = value || null;
  }
  if (body.accountType !== undefined) {
    if (!types.includes(body.accountType)) throw new HttpError("Selecciona un tipo de cuenta válido.");
    patch.account_type = body.accountType;
  }
  if (body.currencyCode !== undefined) {
    const currencyCode = String(body.currencyCode || "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currencyCode)) throw new HttpError("La moneda debe ser un código de tres letras, por ejemplo EUR.");
    if (currencyCode !== String(account.currency_code || "EUR").trim().toUpperCase()) {
      const { count, error } = await db.from("transactions").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("account_id", account.id);
      if (error) throw error;
      if ((count || 0) > 0) throw new HttpError("No puedes cambiar la moneda de una cuenta con movimientos. Crea otra cuenta con la moneda correcta y conserva esta como histórica.", 409);
      patch.currency_code = currencyCode;
    }
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") throw new HttpError("El estado activo debe ser verdadero o falso.");
    patch.is_active = body.isActive;
  }
  let ledger: any[] = [];
  if (body.balance !== undefined) {
    const targetBalance = validateMoneyValue(body.balance, { allowZero: true, allowNegative: true });
    if (!Number.isFinite(targetBalance) || Math.abs(targetBalance) > 999999999999.99) throw new HttpError("El saldo de la cuenta no es válido.");
    ledger = await fetchAllRows(() => db.from("transactions").select("account_id, occurred_on, kind, amount")
      .eq("user_id", userId).eq("account_id", account.id).eq("status", "posted")
      .gte("occurred_on", account.opening_balance_date || "0001-01-01").lte("occurred_on", today)
      .order("occurred_on", { ascending: false }).order("id", { ascending: true }));
    const net = ledger.reduce((total, item) => {
      const amount = Number(item.amount || 0);
      if (item.kind === "income" || item.kind === "transfer_in") return total + amount;
      if (item.kind === "expense" || item.kind === "transfer_out") return total - amount;
      return total;
    }, 0);
    patch.opening_balance = Math.round((targetBalance - net + Number.EPSILON) * 100) / 100;
  }
  if (!Object.keys(patch).length) throw new HttpError("No se han indicado cambios para guardar.");
  patch.updated_at = new Date().toISOString();
  const { data, error } = await db.from("accounts").update(patch).eq("user_id", userId).eq("id", account.id).select(select).single();
  if (error?.code === "23505") throw new HttpError("Ya existe una cuenta con ese nombre.", 409);
  if (error) throw error;
  if (!ledger.length) ledger = await fetchAllRows(() => db.from("transactions").select("account_id, occurred_on, kind, amount")
    .eq("user_id", userId).eq("account_id", account.id).eq("status", "posted")
    .gte("occurred_on", data.opening_balance_date || "0001-01-01").lte("occurred_on", today)
    .order("occurred_on", { ascending: false }).order("id", { ascending: true }));
  return { status: 200, body: mapAccount(data, ledger, today) };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const corsResponse = handleCors(req, "POST, OPTIONS");
  if (corsResponse) return corsResponse;
  const reply = replyForOrigin(origin);
  if (req.method !== "POST") return reply({ error: "Método no permitido." }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply({ error: "Falta la sesión del usuario." }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) return reply({ error: "Falta la configuración de Supabase." }, 500);
  const db = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await db.auth.getUser();
  if (authError || !userData.user) return reply({ error: "La sesión no es válida." }, 401);

  try {
    const { data: rateAllowed, error: rateError } = await db.rpc("consume_user_rate_limit", {
      p_scope: "finance-write",
    });
    if (rateError) throw rateError;
    if (!rateAllowed) return reply({ error: "Has alcanzado el límite de operaciones. Inténtalo más tarde." }, 429);

    const request = await req.json();
    const path = String(request?.path || "");
    const method = String(request?.method || "").toUpperCase();
    const body = request?.body && typeof request.body === "object" ? request.body : {};
    if (!["/api/presupuestos", "/api/pagos-fijos", "/api/compras-cuotas", "/api/compromisos", "/api/deudas", "/api/gastos", "/api/ingresos", "/api/cuentas", "/api/patrimonio"].includes(path)) {
      throw new HttpError("Operación no disponible en Finanzas Mobile.", 404);
    }
    if (!["POST", "PATCH", "DELETE"].includes(method)) throw new HttpError("Método no permitido.", 405);
    const userId = userData.user.id;
    const result = path === "/api/patrimonio"
      ? await portfolio(db, userId, method, body)
      : path === "/api/cuentas" && body.resource === "transfers"
      ? await transfers(db, userId, method, body)
      : path === "/api/cuentas"
        ? await accountOperations(db, userId, method, body)
        : path === "/api/compromisos" && body.resource === "reservations"
      ? await reservations(db, userId, method, body)
      : path === "/api/gastos" || path === "/api/ingresos"
      ? await transactions(db, userId, method, body, path === "/api/ingresos" ? "income" : "expense")
      : path === "/api/presupuestos"
      ? await budgets(db, userId, method, body)
      : path === "/api/pagos-fijos"
        ? await fixedPayments(db, userId, method, body)
        : path === "/api/compras-cuotas"
        ? await installmentPlans(db, userId, method, body)
        : path === "/api/compromisos"
          ? await replenishments(db, userId, method, body)
          : await debts(db, userId, method, body);
    return reply(result.body, result.status);
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    // Only messages written for the user leave the function; database errors can name
    // constraints, columns or row values, so they are logged by kind and code only.
    if (status >= 500) {
      console.error(
        "finance-management-write failed",
        error instanceof Error ? error.name : "unknown",
        (error as { code?: string })?.code || "",
      );
    }
    return reply({
      error: error instanceof HttpError ? error.message : "No se pudo completar la operación financiera. Inténtalo de nuevo.",
    }, status);
  }
});
