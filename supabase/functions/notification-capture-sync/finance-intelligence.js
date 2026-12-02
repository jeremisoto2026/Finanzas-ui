export function normalizeFinanceText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
}

/**
 * Resolve clear direction wording locally before relying on an AI response.
 * In particular, "Jose te ha enviado 310 €" is incoming money, not a debit.
 */
export function classifyExplicitBankNotificationDirection(notificationText) {
  const value = normalizeFinanceText(notificationText);
  if (!value) return null;
  const incoming = /\b(?:te ha[n]? enviado|te ha[n]? transferido|te ha[n]? mandado|has recibido|ha recibido|recibiste|recibimos|transferencia recibida|transferencia entrante|bizum recibido|ingreso recibido|abono recibido|te han ingresado|te han abonado|received from|sent you|has sent you|you have received|you ve received|incoming transfer|transfer received|payment received|credited to your account)\b/.test(value);
  const outgoing = /\b(?:has enviado|has transferido|has mandado|enviaste|transferencia enviada|bizum enviado|has pagado|has gastado|compra realizada|cargo realizado|outgoing transfer|money sent|you paid|you sent)\b/.test(value);
  if (incoming && outgoing) return null;
  return incoming ? "income" : outgoing ? "expense" : null;
}

const EXPENSE_RULES = [
  { pattern: /\b(mercadona|consum|lidl|aldi|carrefour|eroski|alcampo|dia|spar|supercor|ahorramas|mas y mas|masymas|hipercor)\b/i, category: "Alimentación", confidence: 0.97 },
  { pattern: /\b(farmacia|farmacias|farmacia central|farmacia\s+\w+|druni|primor)\b/i, category: "Salud", confidence: 0.94 },
  { pattern: /\b(recibo de electricidad|electricidad|recibo de la luz|recibo de luz|suministro electrico)\b/i, category: "Suministros", confidence: 0.93 },
  { pattern: /\b(recibo de agua|suministro de agua|recibo de gas|suministro de gas|gas natural)\b/i, category: "Suministros", confidence: 0.91 },
  { pattern: /\b(alquiler|arrendamiento|rent)\b/i, category: "Vivienda", confidence: 0.95 },
  { pattern: /\b(taller|mecanico|mantenimiento de moto|reparacion de moto|motocicleta)\b/i, category: "Transporte", confidence: 0.92 },
  { pattern: /\b(casco|guantes|chaqueta|accesorios de moto|equipamiento de moto)\b/i, category: "Transporte", confidence: 0.91 },
  { pattern: /\b(repsol|cepsa|bp|shell|galp|petronor|gasolinera|estacion de servicio)\b/i, category: "Transporte", confidence: 0.96 },
  { pattern: /\b(orange|vodafone|movistar|digi|yoigo|masmovil|lowi)\b/i, category: "Telefonía e Internet", confidence: 0.96 },
  { pattern: /\b(netflix|spotify|disney\+?|hbo|max|prime video|youtube premium|icloud|google one)\b/i, category: "Suscripciones", confidence: 0.95 },
  { pattern: /\b(renfe|emt|metrovalencia|cabify|uber(?!\s*eats)|bolt|free now|freenow)\b/i, category: "Transporte", confidence: 0.93 },
  { pattern: /\b(mediamarkt|media markt|fnac|pc componentes|pccomponentes|pcbox)\b/i, category: "Tecnología", confidence: 0.78 },
  { pattern: /\b(zara|h&m|primark|pull\s*&?\s*bear|bershka|stradivarius|lefties|mango)\b/i, category: "Ropa y calzado", confidence: 0.93 },
];

const CATEGORY_ALIASES = {
  "Alimentación": ["alimentacion", "supermercado", "compra de alimentos"],
  "Salud": ["salud", "farmacia", "medicina"],
  "Transporte": ["transporte", "gasolina", "combustible", "movilidad"],
  "Telefonía e Internet": ["telefonia", "telefono", "internet", "telecomunicaciones"],
  "Suscripciones": ["suscripciones", "suscripcion", "servicios digitales"],
  "Tecnología": ["tecnologia", "electronica", "informatica"],
  "Ropa y calzado": ["ropa", "vestimenta", "calzado"],
  "Restaurantes": ["restaurantes", "restauracion", "comida fuera", "pedidos a domicilio"],
  "Nómina": ["nomina", "salario", "salarios", "payroll"],
  "Cobros de préstamos": ["cobros de prestamos", "prestamo devuelto", "devolucion de prestamo"],
  "Reembolsos y devoluciones": ["reembolsos", "devoluciones", "cashback", "devoluciones de compras"],
  "Intereses y dividendos": ["intereses", "interes", "dividendos", "ingresos financieros"],
  "Prestaciones y ayudas": ["prestaciones", "ayudas", "subsidios", "pension"],
  "Otros ingresos": ["otros ingresos", "ingresos varios"],
  "Suministros": ["suministros", "electricidad", "agua", "gas", "servicios del hogar"],
  "Vivienda": ["vivienda", "alquiler", "arrendamiento", "habitacion", "renta"],
  "Otros gastos": ["otros gastos", "gastos varios"],
}

function resolveCategory(wanted, categories = []) {
  const candidates = [wanted, ...(CATEGORY_ALIASES[wanted] || [])].map(normalizeFinanceText);
  for (const candidate of candidates) {
    const match = categories.find((category) => normalizeFinanceText(category.name) === candidate);
    if (match) return match;
  }
  return null;
}

export function classifyExpenseMerchant(merchant, categories = []) {
  const value = String(merchant || "").trim();
  if (value.length < 2) return { category: null, confidence: 0, requiresReview: true, source: "none" };
  const rule = EXPENSE_RULES.find((entry) => entry.pattern.test(value));
  if (!rule) return { category: null, confidence: 0, requiresReview: true, source: "none" };
  const category = resolveCategory(rule.category, categories);
  if (!category) return { category: null, confidence: 0, requiresReview: true, source: "merchant-pattern" };
  return {
    category,
    confidence: rule.confidence,
    requiresReview: rule.confidence < 0.9,
    source: "merchant-pattern",
  };
}

export function classifyIncomeNotice(reason, categories = []) {
  const value = normalizeFinanceText(reason);
  let wanted = null;
  let confidence = 0;
  if (/\b(nomina|salario|salary|payroll)\b/.test(value)) {
    wanted = "Nómina"; confidence = 0.97;
  } else if (/\b(te ha devuelto|ha devuelto|devuelve|devolvio|devolucion (?:del )?prestamo|prestamo anterior|dinero prestado|prestamo que (?:le )?hiciste)\b/.test(value) && /\bprestamo\b/.test(value)) {
    wanted = "Cobros de préstamos"; confidence = 0.94;
  } else if (/\b(cashback|reembolso|devolucion|refund|reintegro|devuelto)\b/.test(value)) {
    wanted = "Reembolsos y devoluciones"; confidence = 0.94;
  } else if (/\b(interes(?:es)?|interest(?:s)?)\b/.test(value)) {
    wanted = "Intereses y dividendos"; confidence = 0.94;
  } else if (/\b(pension|prestacion|subsidio|beneficio)\b/.test(value)) {
    wanted = "Prestaciones y ayudas"; confidence = 0.9;
  } else if (/\b(abono confirmado|ingreso confirmado)\b/.test(value)) {
    wanted = "Otros ingresos"; confidence = 0.72;
  }
  const category = wanted ? resolveCategory(wanted, categories) : null;
  return {
    category,
    categoryName: category?.name || null,
    confidence: category ? confidence : 0,
    requiresReview: !category || confidence < 0.9,
    source: category ? "notification-signal" : "none",
  };
}
