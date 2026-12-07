import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/** Keeps keyboard focus inside an open modal and restores it when it closes. */
export function useDialogFocus(open, onClose) {
  const dialogRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const getFocusable = () => {
      const dialogItems = Array.from(
        dialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) || [],
      )
      const selectMenuItems = Array.from(
        document.querySelectorAll('.finance-select-menu ' + FOCUSABLE_SELECTOR),
      )
      return [...dialogItems, ...selectMenuItems].filter(
        (element) =>
          element instanceof HTMLElement && element.getClientRects().length > 0,
      )
    }

    const initialTarget = getFocusable()[0] || dialogRef.current
    initialTarget?.focus?.()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && onClose) {
        const nestedMenuOpen = document.querySelector(
          '.finance-select-menu, [data-finance-date-picker-dialog="true"]',
        )
        if (nestedMenuOpen) return
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = getFocusable()
      if (!focusable.length) {
        event.preventDefault()
        dialogRef.current?.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      const focusIsInside =
        dialogRef.current?.contains(active) ||
        active?.closest?.('.finance-select-menu')

      if (event.shiftKey && (active === first || !focusIsInside)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !focusIsInside)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus?.()
    }
  }, [open, onClose])

  return dialogRef
}
