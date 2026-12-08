export const SUPABASE_PAGE_SIZE = 1000

/**
 * Reads every row from a Supabase query in bounded PostgREST ranges.
 * createQuery must return a fresh, fully filtered and ordered query builder
 * for each page so offset pagination remains deterministic.
 */
export async function fetchAllSupabaseRows(createQuery, options = {}) {
  const pageSize = options.pageSize ?? SUPABASE_PAGE_SIZE
  const maxPages = options.maxPages ?? 10_000

  if (typeof createQuery !== 'function') {
    throw new TypeError(
      'Se necesita una función para construir la consulta de Supabase.',
    )
  }
  if (
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > SUPABASE_PAGE_SIZE
  ) {
    throw new RangeError(
      `El tamaño de página debe estar entre 1 y ${SUPABASE_PAGE_SIZE}.`,
    )
  }
  if (!Number.isInteger(maxPages) || maxPages < 1) {
    throw new RangeError('El máximo de páginas debe ser un entero positivo.')
  }

  const rows = []
  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize
    const { data, error } = await createQuery().range(from, from + pageSize - 1)
    if (error) throw error

    const pageRows = Array.isArray(data) ? data : []
    rows.push(...pageRows)
    if (pageRows.length < pageSize) return rows
  }

  throw new Error(
    'La consulta supera el límite de páginas permitido. Reduce el periodo consultado.',
  )
}
