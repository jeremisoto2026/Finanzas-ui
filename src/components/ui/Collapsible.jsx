import { useEffect, useState } from 'react'

const CLOSE_FALLBACK_MS = 320

/**
 * Panel que se abre y se cierra con suavidad (altura y opacidad, 220 ms).
 * Mientras está cerrado no se puede enfocar ni leer (`inert`), y su contenido
 * se desmonta al terminar de cerrarse, como hacía el `{open && ...}` anterior.
 */
export default function Collapsible({ open, id, className = '', children }) {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    if (open || !mounted) return undefined
    const timer = window.setTimeout(() => setMounted(false), CLOSE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [open, mounted])

  return (
    <div
      id={id}
      className={'finance-collapsible' + (open ? ' is-open' : '')}
      inert={open ? undefined : ''}
      aria-hidden={open ? undefined : true}
    >
      <div className="finance-collapsible__inner">
        {mounted && <div className={className}>{children}</div>}
      </div>
    </div>
  )
}
