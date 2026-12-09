import { useEffect, useState } from 'react'
import { subscribeCelebrations } from '@/lib/feedback'

const COLORS = ['#3ecf8e', '#34d399', '#fbbf24', '#fde68a', '#f8fafc']
const PIECES = 28
const DURATION_MS = 1400

/** Confeti breve desde la parte inferior para los momentos especiales. */
export default function CelebrationLayer() {
  const [burst, setBurst] = useState(null)

  useEffect(() => {
    let timeoutId
    const unsubscribe = subscribeCelebrations(() => {
      const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches
      if (reduced) return
      window.clearTimeout(timeoutId)
      setBurst({
        key: Date.now(),
        pieces: Array.from({ length: PIECES }, (_, index) => ({
          id: index,
          color: COLORS[index % COLORS.length],
          x: Math.round((Math.random() - 0.5) * 320),
          y: Math.round(-260 - Math.random() * 260),
          rotate: Math.round((Math.random() - 0.5) * 720),
          delay: Math.round(Math.random() * 120),
          round: index % 3 === 0,
        })),
      })
      timeoutId = window.setTimeout(() => setBurst(null), DURATION_MS + 200)
    })
    return () => {
      unsubscribe()
      window.clearTimeout(timeoutId)
    }
  }, [])

  if (!burst) return null
  return (
    <div
      key={burst.key}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-28 z-[160] flex justify-center lg:bottom-16"
    >
      {burst.pieces.map((piece) => (
        <span
          key={piece.id}
          className="finance-confetti"
          style={{
            background: piece.color,
            borderRadius: piece.round ? '9999px' : '2px',
            '--x': piece.x + 'px',
            '--y': piece.y + 'px',
            '--r': piece.rotate + 'deg',
            animationDelay: piece.delay + 'ms',
          }}
        />
      ))}
    </div>
  )
}
