// Lo que sigue pendiente de una decisión tuya se cuenta siempre, aunque ya
// hayas abierto la pantalla: el número solo baja al registrarlo o descartarlo.
const ALWAYS_VISIBLE_PAGES = new Set(['Movimientos pendientes'])

// Cuenta los gastos por revisar igual que la lista de Revisar: los avisos de
// dos apps del mismo pago (misma pair_key) son un solo movimiento.
export function countPendingPurchases(rows) {
  return new Set(
    (Array.isArray(rows) ? rows : [])
      .map((row) => row.pair_key || row.pairKey || row.id)
      .filter(Boolean),
  ).size
}

export function visibleAttentionCounts(counts = {}, reviewedCounts = {}) {
  return Object.fromEntries(
    Object.entries(counts).map(([page, count]) => [
      page,
      ALWAYS_VISIBLE_PAGES.has(page)
        ? Math.max(0, Number(count || 0))
        : Math.max(0, Number(count || 0) - Number(reviewedCounts[page] || 0)),
    ]),
  )
}
