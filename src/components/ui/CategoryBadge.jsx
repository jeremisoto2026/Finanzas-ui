/**
 * Recuadro con el icono de la categoría en su color (fondo del mismo color,
 * muy suave). Mismo tamaño en todas las listas.
 */
// Color con transparencia; #rrggbb + alfa funciona en cualquier WebView.
const withAlpha = (color, alpha) =>
  /^#[0-9a-f]{6}$/i.test(color) ? color + alpha : color

export default function CategoryBadge({ visual, size = 38, className = '' }) {
  const { Icon, color } = visual
  return (
    <span
      aria-hidden="true"
      className={
        'flex shrink-0 items-center justify-center rounded-[11px] ' + className
      }
      style={{
        width: size,
        height: size,
        color,
        backgroundColor: withAlpha(color, '24'),
        boxShadow: `inset 0 0 0 1px ${withAlpha(color, '2e')}`,
      }}
    >
      <Icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
    </span>
  )
}
