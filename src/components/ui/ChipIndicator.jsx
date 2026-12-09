import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Fondo blanco del filtro elegido que se desliza de un chip a otro. Se coloca
 * dentro del grupo (que debe ser `relative`) y busca el botón con
 * `aria-pressed="true"`. `selected` solo sirve para volver a medir.
 */
export default function ChipIndicator({ selected }) {
  const ref = useRef(null)
  const [box, setBox] = useState(null)
  const firstRef = useRef(true)

  useLayoutEffect(() => {
    const group = ref.current?.parentElement
    if (!group) return undefined
    const measure = () => {
      const chip = group.querySelector('[aria-pressed="true"]')
      if (!chip) return setBox(null)
      setBox({
        left: chip.offsetLeft,
        top: chip.offsetTop,
        width: chip.offsetWidth,
        height: chip.offsetHeight,
      })
      if (!firstRef.current) {
        chip.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest',
        })
      }
      firstRef.current = false
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [selected])

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="finance-chip-indicator pointer-events-none absolute left-0 top-0 rounded-full bg-slate-100"
      style={
        box
          ? {
              width: box.width,
              height: box.height,
              transform: `translate(${box.left}px, ${box.top}px)`,
            }
          : { opacity: 0 }
      }
    />
  )
}
