/** Forma gris con un brillo que la recorre mientras llegan los datos. */
export function Skeleton({ className = '', style }) {
  return (
    <span
      aria-hidden="true"
      className={'finance-skeleton block ' + className}
      style={style}
    />
  )
}

/**
 * Esqueleto de Gastos o Ingresos con la misma forma que la pantalla real:
 * selector de periodo, total, filtros y filas de movimientos.
 */
export function MovementsScreenSkeleton({ label }) {
  return (
    <div role="status" className="mx-auto w-full max-w-3xl space-y-5 pt-2">
      <div className="flex gap-2">
        <Skeleton className="h-12 flex-1 rounded-xl" />
        <Skeleton className="h-12 w-12 rounded-xl" />
      </div>
      <div className="space-y-2.5">
        <Skeleton className="h-3.5 w-40 rounded-full" />
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-3.5 w-56 rounded-full" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {[64, 96, 110, 84].map((width) => (
          <Skeleton
            key={width}
            className="h-9 shrink-0 rounded-full"
            style={{ width }}
          />
        ))}
      </div>
      <Skeleton className="h-40 rounded-2xl" />
      <div className="space-y-1">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3 py-3">
            <Skeleton className="h-[38px] w-[38px] shrink-0 rounded-[11px]" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton
                className="h-3.5 rounded-full"
                style={{ width: `${70 - row * 7}%` }}
              />
              <Skeleton className="h-3 w-1/3 rounded-full" />
            </div>
            <Skeleton className="h-4 w-16 rounded-full" />
          </div>
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  )
}
