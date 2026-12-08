import { merchantKeyFromName } from './merchant-normalizer.js'
import { normalizeCategoryName } from './category-utils.js'

/**
 * Tarea 7.4: refuerza (o crea) la regla del comercio cuando el usuario confirma un gasto
 * capturado. La confianza la calcula la base de datos (0,75 → 0,90 → 0,95) y RLS limita la
 * escritura al propio usuario. Un fallo aquí nunca impide registrar el gasto.
 */
export async function reinforceMerchantRuleFromConfirmation({
  supabase,
  merchant,
  categoryId,
}) {
  if (!supabase || !categoryId) return null
  const merchantName = String(merchant || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
  const merchantKey = merchantKeyFromName(merchantName)
  if (merchantKey.length < 2) return null
  try {
    const { data, error } = await supabase.rpc(
      'reinforce_merchant_category_rule',
      {
        p_merchant_key: merchantKey,
        p_merchant_name: merchantName,
        p_category_id: categoryId,
      },
    )
    if (error) return null
    return data || null
  } catch {
    return null
  }
}

/**
 * Cuando el usuario cambia a mano la categoría de un gasto, la app aprende que ese
 * comercio va en la nueva categoría (mismo refuerzo que al confirmar una captura).
 * Solo actúa si la categoría ha cambiado de verdad. Un fallo nunca bloquea el guardado.
 */
export async function learnMerchantCategoryFromEdit({
  supabase,
  merchant,
  previousCategory,
  nextCategory,
}) {
  const before = normalizeCategoryName(previousCategory)
  const after = normalizeCategoryName(nextCategory)
  if (!supabase || !after || before === after) return null
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, direction')
      .eq('is_active', true)
    if (error || !Array.isArray(data)) return null
    const category = data.find(
      (item) =>
        normalizeCategoryName(item.name) === after &&
        item.direction !== 'income',
    )
    if (!category) return null
    return await reinforceMerchantRuleFromConfirmation({
      supabase,
      merchant,
      categoryId: category.id,
    })
  } catch {
    return null
  }
}
