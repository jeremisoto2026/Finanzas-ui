import { useEffect, useRef, useState } from 'react'

const easeOut = (t) => 1 - Math.pow(1 - t, 3)

/**
 * Devuelve `target` y, cuando cambia, pasa del valor anterior al nuevo en
 * `duration` ms. Solo es para mostrar: el valor final es exactamente `target`.
 * Al montar no anima (no queremos números moviéndose cada vez que se entra).
 */
export function useTweenedNumber(target, duration = 600) {
  const numericTarget = Number(target)
  const [value, setValue] = useState(numericTarget)
  const fromRef = useRef(numericTarget)
  const frameRef = useRef(0)

  useEffect(() => {
    const from = fromRef.current
    fromRef.current = numericTarget
    if (!Number.isFinite(numericTarget) || !Number.isFinite(from)) {
      setValue(numericTarget)
      return undefined
    }
    if (from === numericTarget) return undefined
    const reduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    )?.matches
    if (reduced) {
      setValue(numericTarget)
      return undefined
    }
    const start = performance.now()
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration)
      setValue(
        progress === 1
          ? numericTarget
          : from + (numericTarget - from) * easeOut(progress),
      )
      if (progress < 1) frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameRef.current)
  }, [numericTarget, duration])

  return value
}
