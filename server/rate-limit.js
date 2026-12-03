export async function enforceUserRateLimit(supabase, scope = 'finance-write') {
  const { data, error } = await supabase.rpc('consume_user_rate_limit', { p_scope: scope })
  if (error) throw error
  if (data !== true) {
    const rateLimitError = new Error(
      scope === 'finance-ai-lab'
        ? 'Has alcanzado el límite de análisis. Inténtalo más tarde.'
        : 'Has alcanzado el límite de operaciones. Inténtalo más tarde.',
    )
    rateLimitError.statusCode = 429
    throw rateLimitError
  }
}
