import { useId } from 'react'

/**
 * Logo de Finanzas que se dibuja: primero el anillo verde y el arco dorado, y
 * después aparece la «F». Con `pulse` late suavemente (pantallas de carga).
 * Mismo dibujo que public/finanzas-icon.svg. Respeta «reducir movimiento».
 */
export default function AnimatedLogo({
  size = 56,
  pulse = false,
  className = '',
}) {
  const id = useId().replace(/:/g, '')
  const gold = `${id}-gold`
  const bg = `${id}-bg`
  const ring = `${id}-ring`
  const disc = `${id}-disc`

  return (
    <svg
      viewBox="0 0 128 128"
      width={size}
      height={size}
      role="img"
      aria-label="Finanzas"
      className={
        'finance-logo ' + (pulse ? 'finance-logo--pulse ' : '') + className
      }
    >
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset=".5" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id={bg} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#020617" />
        </linearGradient>
        <linearGradient id={ring} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6ee7b7" />
          <stop offset=".55" stopColor="#10b981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <radialGradient id={disc} cx=".5" cy=".32" r=".85">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#050b18" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="126" height="126" rx="30" fill={`url(#${bg})`} />
      <g transform="translate(64 64) scale(0.7797) translate(-64 -64)">
        <circle cx="64" cy="64" r="45" fill={`url(#${disc})`} />
        <path
          className="finance-logo-stroke finance-logo-stroke--1"
          pathLength="1"
          d="M86.82 112.94 A54 54 0 1 1 59.29 10.21"
          fill="none"
          stroke={`url(#${ring})`}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          className="finance-logo-stroke finance-logo-stroke--2"
          pathLength="1"
          d="M77.98 11.84 A54 54 0 0 1 108.23 33.03"
          fill="none"
          stroke={`url(#${gold})`}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          className="finance-logo-stroke finance-logo-stroke--3"
          pathLength="1"
          d="M116.16 50.02 A54 54 0 0 1 102.18 102.18"
          fill="none"
          stroke="#34d399"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <g className="finance-logo-mark">
          <g transform="translate(64 64) scale(0.676) translate(-63 -64)">
            <path d="M40 30 H92 L84 48 H58 V98 H40 Z" fill="#f8fafc" />
            <path d="M64 58 H85 L77 76 H64 Z" fill="#34d399" />
          </g>
        </g>
      </g>
    </svg>
  )
}
