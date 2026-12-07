import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Normaliza el código de la app para que los tests de contrato comprueben
 * qué hace, no cómo lo ha partido en líneas el formateador (Prettier).
 */
export function flattenSource(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/([([]) /g, '$1')
    .replace(/,? ([)\]])/g, '$1')
    .replace(/, \}/g, ' }')
    .replace(/ \.(?=[A-Za-z_$])/g, '.')
    .replace(/ ?> </g, '><')
}

/** Lee un archivo; los de `src/` se devuelven normalizados con flattenSource. */
export function createSourceReader(root) {
  return (path) => {
    const text = readFileSync(resolve(root, path), 'utf8')
    return path.startsWith('src/') ? flattenSource(text) : text
  }
}
