import { isLongConcept } from './quick-entry-parser.js'

/**
 * ¿Necesita la frase ayuda de la IA? Solo cuando el intérprete del móvil no ha
 * sacado un importe, o le falta el concepto o la categoría de algún gasto. Así
 * casi todas las frases se resuelven en el dispositivo y el cupo de IA dura.
 */
export function needsAiHelp(entries, kind = 'expense') {
  const valid = entries.filter((entry) => entry.monto)
  if (!valid.length) return true
  return valid.some(
    (entry) =>
      !entry.concepto ||
      entry.conceptoRecortado ||
      isLongConcept(entry.concepto) ||
      (kind === 'expense' && !entry.categoria),
  )
}

/**
 * Junta lo que entendió el móvil con lo que propone la IA. El importe del móvil
 * manda (es exacto); la IA rellena lo que falta. Si el móvil no encontró nada, o
 * la IA separa los movimientos de otra forma y el móvil no tenía importes, se
 * usa la propuesta de la IA.
 */
export function mergeWithAi(localEntries, aiEntries) {
  const local = localEntries.filter((entry) => entry.monto)
  if (!aiEntries?.length) return local
  if (!local.length) return aiEntries
  if (local.length !== aiEntries.length) return local
  return local.map((entry, index) => {
    const ai = aiEntries[index]
    const merged = { ...entry }
    for (const field of [
      'concepto',
      'fecha',
      'cuentaId',
      'categoria',
      'metodo',
    ]) {
      if (!merged[field] && ai[field]) merged[field] = ai[field]
    }
    // Si el móvil dejó la frase casi entera como concepto, vale más el resumen
    // corto de la IA.
    if (
      ai.concepto &&
      (entry.conceptoRecortado || isLongConcept(entry.concepto))
    )
      merged.concepto = ai.concepto
    delete merged.conceptoRecortado
    return merged
  })
}
