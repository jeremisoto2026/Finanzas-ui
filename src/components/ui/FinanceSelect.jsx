import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  Briefcase,
  Calendar,
  Car,
  Check,
  ChevronDown,
  CreditCard,
  Film,
  Gift,
  Heart,
  Home,
  Landmark,
  Laptop,
  MoreHorizontal,
  Receipt,
  Shirt,
  ShoppingCart,
  Smartphone,
  Users,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react'
import './FinanceSelect.css'

const ICON_RULES = [
  {
    pattern: /aliment|comida|compra|mercad|supermerc|restaur|caf[eé]/,
    Icon: ShoppingCart,
    tone: 'emerald',
  },
  {
    pattern: /educaci|estudio|formaci|libro|curso/,
    Icon: BookOpen,
    tone: 'sky',
  },
  { pattern: /familia|hijo|niñ|bebe|mascota/, Icon: Users, tone: 'pink' },
  {
    pattern: /ocio|cine|entreten|juego|streaming|m[uú]sica/,
    Icon: Film,
    tone: 'violet',
  },
  { pattern: /ropa|calzado|vestir|textil/, Icon: Shirt, tone: 'fuchsia' },
  {
    pattern: /salud|farmacia|m[eé]dic|dent|hospital/,
    Icon: Heart,
    tone: 'rose',
  },
  {
    pattern: /servicio|suscrip|factura|internet|telefon|luz|agua|gas/,
    Icon: Receipt,
    tone: 'amber',
  },
  {
    pattern: /tecnolog|inform[aá]tic|ordenador|port[aá]til|electr[oó]nic/,
    Icon: Laptop,
    tone: 'cyan',
  },
  {
    pattern:
      /transporte|gasolina|combustible|coche|patinete|taxi|parking|viaje|bus|metro/,
    Icon: Car,
    tone: 'amber',
  },
  {
    pattern: /hogar|vivienda|alquiler|casa|mueble|reparaci[oó]n/,
    Icon: Home,
    tone: 'orange',
  },
  {
    pattern: /n[oó]mina|trabajo|reparto|salario|ingreso laboral/,
    Icon: Briefcase,
    tone: 'blue',
  },
  { pattern: /regalo|donaci[oó]n|celebraci[oó]n/, Icon: Gift, tone: 'pink' },
  { pattern: /bbva|revolut|banco|bank|entidad/, Icon: Landmark, tone: 'sky' },
  { pattern: /efectivo|cash|billete/, Icon: Banknote, tone: 'emerald' },
  {
    pattern: /tarjeta|cr[eé]dito|d[eé]bito|card/,
    Icon: CreditCard,
    tone: 'violet',
  },
  {
    pattern: /bizum|transfer|traspaso|movimiento entre/,
    Icon: ArrowLeftRight,
    tone: 'cyan',
  },
  {
    pattern: /monedero|wallet|google pay|google wallet/,
    Icon: Wallet,
    tone: 'emerald',
  },
  { pattern: /ahorro|hucha|reserva/, Icon: Wallet, tone: 'teal' },
  {
    pattern: /mes|fecha|d[ií]a|hora|vencimiento|periodo|frecuencia/,
    Icon: Calendar,
    tone: 'sky',
  },
  {
    pattern: /m[oó]vil|smartphone|tel[eé]fono/,
    Icon: Smartphone,
    tone: 'cyan',
  },
  { pattern: /wifi|internet/, Icon: Wifi, tone: 'cyan' },
  { pattern: /electricidad|energ[ií]a/, Icon: Zap, tone: 'amber' },
]

const TONE_CLASSES = {
  emerald: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/15',
  sky: 'bg-sky-500/10 text-sky-300 ring-sky-500/15',
  pink: 'bg-pink-500/10 text-pink-300 ring-pink-500/15',
  violet: 'bg-violet-500/10 text-violet-300 ring-violet-500/15',
  fuchsia: 'bg-fuchsia-500/10 text-fuchsia-300 ring-fuchsia-500/15',
  rose: 'bg-rose-500/10 text-rose-300 ring-rose-500/15',
  amber: 'bg-amber-500/10 text-amber-300 ring-amber-500/15',
  cyan: 'bg-cyan-500/10 text-cyan-300 ring-cyan-500/15',
  orange: 'bg-orange-500/10 text-orange-300 ring-orange-500/15',
  blue: 'bg-blue-500/10 text-blue-300 ring-blue-500/15',
  teal: 'bg-teal-500/10 text-teal-300 ring-teal-500/15',
}

function nodeText(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (isValidElement(node)) return nodeText(node.props.children)
  return ''
}

function parseOptions(children) {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return []
    if (child.type === Fragment) return parseOptions(child.props.children)
    if (child.type === 'optgroup') {
      return [
        {
          type: 'group',
          key: child.key || child.props.label,
          label: child.props.label || '',
          options: parseOptions(child.props.children),
        },
      ]
    }
    if (child.type !== 'option') return []
    const label = nodeText(child.props.children).trim()
    const optionValue =
      child.props.value === undefined ? label : String(child.props.value)
    return [
      {
        type: 'option',
        key: child.key || `${optionValue}-${label}`,
        value: optionValue,
        label,
        disabled: Boolean(child.props.disabled),
        selected: Boolean(child.props.selected),
      },
    ]
  })
}

function flattenOptions(items) {
  return items.flatMap((item) =>
    item.type === 'group' ? flattenOptions(item.options) : [item],
  )
}

// Recuadro del icono pintado con un color concreto (el de la categoría).
function iconColorStyle(color) {
  if (!color) return undefined
  return {
    color,
    backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`,
    '--tw-ring-color': `color-mix(in srgb, ${color} 22%, transparent)`,
  }
}

function getOptionIcon(label = '') {
  const normalized = String(label)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  return (
    ICON_RULES.find((item) => item.pattern.test(normalized)) || {
      Icon: MoreHorizontal,
      tone: 'emerald',
    }
  )
}

export default function FinanceSelect({
  children,
  value,
  defaultValue,
  onChange,
  name,
  id,
  required = false,
  disabled = false,
  className = '',
  // compact: filtro pequeño de una línea (sin icono), para cabeceras de listas.
  compact = false,
  placeholder,
  // optionIcon(option): { Icon, tone } para fijar el icono de cada opción en vez
  // de adivinarlo por el texto (p. ej. el selector de iconos de categorías).
  optionIcon,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...buttonProps
}) {
  const options = useMemo(() => parseOptions(children), [children])
  const flatOptions = useMemo(() => flattenOptions(options), [options])
  const [internalValue, setInternalValue] = useState(() => {
    if (defaultValue !== undefined) return String(defaultValue ?? '')
    const selected = flatOptions.find((option) => option.selected)
    return (
      selected?.value ??
      flatOptions.find((option) => !option.disabled)?.value ??
      ''
    )
  })
  const [open, setOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState(null)
  const didFocusMenuRef = useRef(false)
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const triggerRef = useRef(null)
  const currentValue = value !== undefined ? String(value ?? '') : internalValue
  const selectedOption = flatOptions.find(
    (option) => option.value === currentValue,
  )
  const selectedLabel =
    selectedOption?.label ||
    placeholder ||
    flatOptions[0]?.label ||
    'Seleccionar'
  const resolveIcon = (option) =>
    (option && optionIcon?.(option)) || getOptionIcon(option?.label)
  const selectedIcon = resolveIcon(selectedOption || { label: selectedLabel })
  const SelectedIcon = selectedIcon.Icon

  useEffect(() => {
    if (!open) {
      didFocusMenuRef.current = false
      setMenuPosition(null)
      return undefined
    }
    didFocusMenuRef.current = false
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const gap = 8
      const safeTop = 76
      const safeBottom = 16
      const below = window.innerHeight - rect.bottom - safeBottom - gap
      const above = rect.top - safeTop - gap
      const openAbove = below < 220 && above > below
      const maxHeight = Math.max(112, Math.min(288, openAbove ? above : below))
      const width = Math.min(
        Math.max(rect.width, compact ? 220 : 0),
        window.innerWidth - 24,
      )
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - width - 12),
      )
      setMenuPosition(
        openAbove
          ? {
              left,
              width,
              bottom: window.innerHeight - rect.top + gap,
              maxHeight,
            }
          : { left, width, top: rect.bottom + gap, maxHeight },
      )
    }
    const closeWhenOutside = (event) => {
      if (
        rootRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      )
        return
      setOpen(false)
    }
    updatePosition()
    document.addEventListener('pointerdown', closeWhenOutside)
    document.addEventListener('focusin', closeWhenOutside)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('pointerdown', closeWhenOutside)
      document.removeEventListener('focusin', closeWhenOutside)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, compact])

  useEffect(() => {
    if (!open || !menuPosition || didFocusMenuRef.current) return
    const activeOption =
      menuRef.current?.querySelector('[aria-selected="true"]:not(:disabled)') ||
      menuRef.current?.querySelector('[role="option"]:not(:disabled)')
    activeOption?.focus()
    didFocusMenuRef.current = true
  }, [open, menuPosition])

  const chooseOption = (option) => {
    if (option.disabled || disabled) return
    if (value === undefined) setInternalValue(option.value)
    onChange?.({ target: { name, value: option.value } })
    setOpen(false)
    triggerRef.current?.focus()
  }

  const focusRelativeOption = (event, direction) => {
    const available = Array.from(
      menuRef.current?.querySelectorAll('[role="option"]:not(:disabled)') || [],
    )
    if (!available.length) return
    const currentIndex = available.indexOf(document.activeElement)
    const nextIndex =
      direction === 'first'
        ? 0
        : direction === 'last'
          ? available.length - 1
          : (currentIndex + direction + available.length) % available.length
    event.preventDefault()
    available[nextIndex]?.focus()
  }

  const renderOption = (option) => {
    const { Icon, tone, color } = resolveIcon(option)
    const selected = option.value === currentValue
    return (
      <button
        key={option.key}
        type="button"
        role="option"
        aria-selected={selected}
        disabled={option.disabled}
        onClick={() => chooseOption(option)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') focusRelativeOption(event, 1)
          if (event.key === 'ArrowUp') focusRelativeOption(event, -1)
          if (event.key === 'Home') focusRelativeOption(event, 'first')
          if (event.key === 'End') focusRelativeOption(event, 'last')
          if (event.key === 'Escape') {
            event.preventDefault()
            setOpen(false)
            triggerRef.current?.focus()
          }
        }}
        className={`finance-select-option flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${selected ? 'is-selected' : ''}`}
      >
        <span
          className={`finance-select-option-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${color ? '' : TONE_CLASSES[tone] || TONE_CLASSES.emerald}`}
          style={iconColorStyle(color)}
        >
          <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 truncate">{option.label}</span>
        {selected && (
          <Check
            size={17}
            className="shrink-0 text-emerald-300"
            aria-hidden="true"
          />
        )}
      </button>
    )
  }

  const renderMenuItems = (items) =>
    items.map((item) =>
      item.type === 'group' ? (
        <div
          key={item.key}
          role="group"
          aria-label={item.label || undefined}
          className="finance-select-group"
        >
          {item.label && (
            <div className="finance-select-group-label">{item.label}</div>
          )}
          <div className="space-y-1">{item.options.map(renderOption)}</div>
        </div>
      ) : (
        renderOption(item)
      ),
    )

  return (
    <div ref={rootRef} className="finance-select-root relative w-full">
      <button
        {...buttonProps}
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id || name || 'finance-select'}-listbox`}
        aria-required={required || undefined}
        className={`finance-select-trigger flex w-full items-center justify-between text-left outline-none transition ${compact ? 'min-h-9 gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium' : 'min-h-11 gap-3 rounded-xl border px-3.5 py-2.5 text-sm'} ${className}`}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
          }
          if (event.key === 'Escape') setOpen(false)
          buttonProps.onKeyDown?.(event)
        }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-3">
          {!compact && (
            <span
              className={`finance-select-current-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${selectedIcon.color ? '' : TONE_CLASSES[selectedIcon.tone] || TONE_CLASSES.emerald}`}
              style={iconColorStyle(selectedIcon.color)}
            >
              <SelectedIcon size={16} strokeWidth={1.9} aria-hidden="true" />
            </span>
          )}
          <span className="truncate">{selectedLabel}</span>
        </span>
        <ChevronDown
          size={compact ? 14 : 17}
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open &&
        menuPosition &&
        createPortal(
          <div
            ref={menuRef}
            id={`${id || name || 'finance-select'}-listbox`}
            role="listbox"
            aria-label={ariaLabel || 'Opciones'}
            aria-labelledby={ariaLabelledBy}
            className="finance-select-menu finance-pop-in overflow-y-auto rounded-2xl p-2 shadow-2xl"
            style={{
              transformOrigin:
                menuPosition.bottom != null ? 'bottom center' : 'top center',
              position: 'fixed',
              left: menuPosition.left,
              width: menuPosition.width,
              top: menuPosition.top,
              bottom: menuPosition.bottom,
              maxHeight: menuPosition.maxHeight,
            }}
          >
            {renderMenuItems(options)}
          </div>,
          document.body,
        )}
      <input
        type="text"
        className="finance-select-validation"
        tabIndex={-1}
        aria-hidden="true"
        inputMode="none"
        onChange={() => {}}
        name={name}
        value={currentValue}
        required={required}
        disabled={disabled}
      />
    </div>
  )
}
