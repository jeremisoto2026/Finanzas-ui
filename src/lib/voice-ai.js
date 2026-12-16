import { supabase } from './supabase.js'

export { mergeWithAi, needsAiHelp } from './voice-ai-merge.js'

/**
 * Pide a la IA que interprete la frase. Devuelve [] si no hay cupo, falla la red
 * o tarda demasiado: el usuario sigue con lo que entendió el móvil.
 */
export async function interpretWithAi({
  text,
  today,
  kind,
  categories,
  accounts,
}) {
  const request = supabase.functions.invoke('voice-entry-ai', {
    body: {
      text: String(text || '').slice(0, 400),
      today,
      kind,
      categories: (categories || []).slice(0, 80),
      accounts: (accounts || [])
        .filter((account) => account?.isActive !== false && account?.id)
        .slice(0, 30)
        .map((account) => ({ id: account.id, name: account.name })),
    },
  })
  const timeout = new Promise((resolve) =>
    setTimeout(
      () => resolve({ data: null, error: new Error('timeout') }),
      9000,
    ),
  )
  try {
    const { data, error } = await Promise.race([request, timeout])
    if (error || !data?.ok || !Array.isArray(data.entries)) {
      return { entries: [], limited: Boolean(data?.limited) }
    }
    return { entries: data.entries, limited: false }
  } catch {
    return { entries: [], limited: false }
  }
}
