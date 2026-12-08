import { useCallback, useState } from 'react'

const MAX_IDS = 300

function read(storageKey) {
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey) || '[]')
    return Array.isArray(value)
      ? value.filter((id) => typeof id === 'string')
      : []
  } catch {
    return []
  }
}

/** Avisos que el usuario ha descartado; se guardan solo en este dispositivo. */
export function useDismissedIds(storageKey) {
  const [ids, setIds] = useState(() => read(storageKey))
  const dismiss = useCallback(
    (id) => {
      setIds((current) => {
        const next = [...current.filter((item) => item !== id), id].slice(
          -MAX_IDS,
        )
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next))
        } catch {
          // Sin almacenamiento disponible: el descarte dura hasta cerrar la app.
        }
        return next
      })
    },
    [storageKey],
  )
  return [ids, dismiss]
}
