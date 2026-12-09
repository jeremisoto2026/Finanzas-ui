/**
 * Lista vacía: el icono flota despacio y dos ondas salen de él, como si
 * esperara su primer movimiento. Sin movimiento si se pide «reducir movimiento».
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
  dashed = false,
  className = '',
  children,
}) {
  return (
    <div
      className={
        'finance-empty rounded-2xl border bg-slate-900 px-5 py-12 text-center ' +
        (dashed ? 'border-dashed border-white/10 ' : 'border-white/[0.06] ') +
        className
      }
    >
      <span className="finance-empty-art relative mx-auto flex h-14 w-14 items-center justify-center">
        <span className="finance-empty-wave" aria-hidden="true" />
        <span
          className="finance-empty-wave finance-empty-wave--late"
          aria-hidden="true"
        />
        <span className="finance-empty-icon relative flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-slate-800 text-slate-300">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </span>
      <p className="mt-4 text-sm font-semibold text-slate-200">{title}</p>
      {description && (
        <p className="mx-auto mt-1 max-w-xs text-balance text-xs leading-5 text-slate-400">
          {description}
        </p>
      )}
      {children}
    </div>
  )
}
