import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Archive,
  Check,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { normalizeCategoryName } from '@/lib/category-utils'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { CATEGORY_ICON_COMPONENTS, categoryVisual } from '@/lib/category-icons'

const ICONS = CATEGORY_ICON_COMPONENTS
// Tono del recuadro de cada icono en el selector (claves de FinanceSelect).
const ICON_TONES = {
  house: 'orange',
  'shopping-basket': 'emerald',
  'car-front': 'amber',
  'heart-pulse': 'rose',
  'graduation-cap': 'violet',
  shirt: 'fuchsia',
  utensils: 'amber',
  'gamepad-2': 'violet',
  zap: 'amber',
  smartphone: 'cyan',
  repeat: 'teal',
  'shield-check': 'blue',
  wallet: 'emerald',
  'user-round': 'sky',
  plane: 'sky',
  'paw-print': 'orange',
  receipt: 'blue',
  package: 'teal',
  briefcase: 'blue',
  'calendar-clock': 'sky',
  'hand-coins': 'amber',
  'hand-heart': 'pink',
  tag: 'violet',
  'refresh-ccw': 'cyan',
  gift: 'pink',
  'trending-up': 'emerald',
  'plus-circle': 'teal',
}
const iconOptionVisual = (option) => {
  const Icon = ICONS[option.value]
  return Icon ? { Icon, tone: ICON_TONES[option.value] || 'emerald' } : null
}
const ICON_OPTIONS = [
  ['house', 'Vivienda'],
  ['shopping-basket', 'Compra'],
  ['car-front', 'Vehículo'],
  ['heart-pulse', 'Salud'],
  ['graduation-cap', 'Educación'],
  ['shirt', 'Ropa'],
  ['utensils', 'Restaurantes'],
  ['gamepad-2', 'Ocio'],
  ['zap', 'Suministros'],
  ['smartphone', 'Tecnología'],
  ['repeat', 'Suscripción'],
  ['shield-check', 'Seguro'],
  ['wallet', 'Finanzas'],
  ['user-round', 'Personal'],
  ['plane', 'Viajes'],
  ['paw-print', 'Mascotas'],
  ['receipt', 'Impuestos'],
  ['package', 'Otros'],
  ['briefcase', 'Trabajo'],
  ['calendar-clock', 'Calendario'],
  ['hand-coins', 'Dinero'],
  ['hand-heart', 'Ayudas'],
  ['tag', 'Ventas'],
  ['refresh-ccw', 'Devoluciones'],
  ['gift', 'Regalo'],
  ['trending-up', 'Inversión'],
  ['plus-circle', 'Adicional'],
]
const COLORS = [
  '#34d399',
  '#60a5fa',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb923c',
  '#2dd4bf',
  '#818cf8',
  '#f87171',
  '#94a3b8',
]
const COLLAPSED_COUNT = 6
const EMPTY_FORM = {
  name: '',
  direction: 'expense',
  iconKey: 'tag',
  colorHex: '#64748b',
}

// Mismo icono que en Gastos e Ingresos: el elegido, el del catálogo o el que
// se deduce del nombre (las categorías antiguas guardan «tag» por defecto).
function CategoryRowIcon({ item }) {
  const saved = new Map([
    [
      normalizeCategoryName(item.name),
      { iconKey: item.icon_key, colorHex: item.color_hex },
    ],
  ])
  const { Icon, color } = categoryVisual(
    item.name,
    item.direction === 'income' ? 'income' : 'expense',
    saved,
  )
  return <Icon size={15} style={{ color }} strokeWidth={1.9} />
}

export default function CategoryManager() {
  const { user } = useAuth()
  const confirm = useConfirmationDialog()
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('active')
  const [directionFilter, setDirectionFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [expanded, setExpanded] = useState(false)

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setError('')
    const { data, error: loadError } = await supabase
      .from('categories')
      .select('id, name, direction, is_active, is_default, icon_key, color_hex')
      .eq('user_id', user.id)
      .order('name', { ascending: true })
    if (loadError)
      setError(loadError.message || 'No se pudieron cargar tus categorías.')
    else setItems(data || [])
    setLoading(false)
  }, [user?.id])

  useEffect(() => {
    void load()
  }, [load])

  const visibleItems = useMemo(
    () =>
      items.filter((item) => {
        const statusMatch =
          filter === 'archived' ? !item.is_active : item.is_active
        const directionMatch =
          directionFilter === 'all' ||
          item.direction === directionFilter ||
          item.direction === 'both'
        const searchMatch =
          !search.trim() ||
          item.name
            .toLocaleLowerCase('es')
            .includes(search.trim().toLocaleLowerCase('es'))
        return statusMatch && directionMatch && searchMatch
      }),
    [items, filter, directionFilter, search],
  )

  const openNew = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setNotice('')
    setError('')
    setShowForm(true)
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setForm({
      name: item.name || '',
      direction: item.direction || 'expense',
      iconKey: item.icon_key || 'tag',
      colorHex: item.color_hex || '#64748b',
    })
    setNotice('')
    setError('')
    setShowForm(true)
  }

  const save = async (event) => {
    event.preventDefault()
    if (saving) return
    const name = String(form.name || '')
      .normalize('NFKC')
      .trim()
      .replace(/\s+/g, ' ')
    if (name.length < 2 || name.length > 60) {
      setError('El nombre debe tener entre 2 y 60 caracteres.')
      return
    }
    const duplicate = items.find(
      (item) =>
        normalizeCategoryName(item.name) === normalizeCategoryName(name) &&
        item.id !== editingId,
    )
    if (duplicate) {
      setError(
        'Ya existe una categoría con ese nombre. Recupera la archivada o edita la existente.',
      )
      return
    }
    if (!['expense', 'income', 'both'].includes(form.direction)) {
      setError('Selecciona el tipo de categoría.')
      return
    }

    setSaving(true)
    setError('')
    const original = items.find((item) => item.id === editingId)
    const patch = {
      name,
      direction: form.direction,
      icon_key: form.iconKey,
      color_hex: form.colorHex,
      ...(original && original.name !== name ? { is_default: false } : {}),
    }
    const query = editingId
      ? supabase
          .from('categories')
          .update(patch)
          .eq('id', editingId)
          .eq('user_id', user.id)
      : supabase.from('categories').insert({
          user_id: user.id,
          ...patch,
          is_active: true,
          is_default: false,
        })
    const { error: saveError } = await query
    setSaving(false)
    if (saveError) {
      setError(
        saveError.code === '23505'
          ? 'Ya existe una categoría con ese nombre.'
          : saveError.message || 'No se pudo guardar la categoría.',
      )
      return
    }
    setShowForm(false)
    setNotice(
      editingId ? 'Categoría actualizada.' : 'Categoría personalizada creada.',
    )
    await load()
  }

  const setActive = async (item, active) => {
    if (!active) {
      const accepted = await confirm({
        title: '¿Archivar esta categoría?',
        description: `"${item.name}" dejará de aparecer en nuevos movimientos y clasificaciones. Sus movimientos, presupuestos e historial se conservarán.`,
        confirmLabel: 'Archivar categoría',
      })
      if (!accepted) return
    }
    const { error: updateError } = await supabase
      .from('categories')
      .update({ is_active: active })
      .eq('id', item.id)
      .eq('user_id', user.id)
    if (updateError)
      setError(updateError.message || 'No se pudo actualizar la categoría.')
    else {
      setError('')
      setNotice(
        active
          ? 'Categoría restaurada.'
          : 'Categoría archivada; sus referencias históricas siguen intactas.',
      )
      await load()
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Tag className="h-4 w-4 shrink-0 text-emerald-300" />
        <h2 className="text-sm font-semibold text-slate-100">Categorías</h2>
        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs tabular-nums text-slate-300">
          {items.filter((item) => item.is_active).length}
        </span>
        <button
          type="button"
          onClick={openNew}
          className="ml-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" /> Añadir
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="flex shrink-0 rounded-lg bg-slate-800/60 p-0.5">
          {[
            ['all', 'Todas'],
            ['expense', 'Gastos'],
            ['income', 'Ingresos'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirectionFilter(value)}
              aria-pressed={directionFilter === value}
              className={`rounded-md px-2 py-1 text-xs font-semibold transition ${directionFilter === value ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar…"
            aria-label="Buscar categoría"
            className="h-8 w-full rounded-lg border border-white/[0.06] bg-slate-950/60 pl-7 pr-2 text-xs text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => setFilter(filter === 'active' ? 'archived' : 'active')}
          aria-pressed={filter === 'archived'}
          aria-label={
            filter === 'active' ? 'Ver archivadas' : 'Volver a activas'
          }
          title={filter === 'active' ? 'Ver archivadas' : 'Volver a activas'}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${filter === 'archived' ? 'bg-amber-500/15 text-amber-200' : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'}`}
        >
          <Archive className="h-3.5 w-3.5" />
        </button>
      </div>
      {filter === 'archived' && (
        <p className="text-xs text-amber-200/80">
          Mostrando categorías archivadas.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
        >
          {notice}
        </p>
      )}
      {showForm && (
        <form
          onSubmit={save}
          className="space-y-3 rounded-2xl border border-white/10 bg-slate-950/60 p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">
              {editingId ? 'Editar categoría' : 'Crear categoría'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Cerrar formulario"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <label className="block text-xs font-medium text-slate-300">
            Nombre
            <input
              autoFocus
              maxLength={60}
              required
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="Ej. Bicicleta, Mascotas, Ahorro…"
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-300">
              Tipo
              <FinanceSelect
                value={form.direction}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    direction: event.target.value,
                  }))
                }
                className="mt-1.5 w-full"
              >
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
                <option value="both">Gasto e ingreso</option>
              </FinanceSelect>
            </label>
            <label className="block text-xs font-medium text-slate-300">
              Icono
              <FinanceSelect
                value={form.iconKey}
                optionIcon={iconOptionVisual}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    iconKey: event.target.value,
                  }))
                }
                className="mt-1.5 w-full"
              >
                {ICON_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </FinanceSelect>
            </label>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-300">Color</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() =>
                    setForm((current) => ({ ...current, colorHex: color }))
                  }
                  aria-label={`Elegir color ${color}`}
                  aria-pressed={form.colorHex === color}
                  className={`h-8 w-8 rounded-full border-2 ${form.colorHex === color ? 'border-white ring-2 ring-emerald-400/50' : 'border-transparent'}`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {saving ? 'Guardando…' : 'Guardar categoría'}
            </button>
          </div>
        </form>
      )}
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando categorías…
        </div>
      ) : visibleItems.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-slate-400">
          {filter === 'archived'
            ? 'No tienes categorías archivadas.'
            : 'No hay categorías activas.'}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/[0.06] divide-y divide-white/[0.06]">
          {(expanded || search.trim()
            ? visibleItems
            : visibleItems.slice(0, COLLAPSED_COUNT)
          ).map((item) => (
            <article
              key={item.id}
              className="flex min-h-10 min-w-0 items-center gap-2 bg-slate-950/25 px-2.5 py-1"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800/80">
                <CategoryRowIcon item={item} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-100">
                  {item.name}
                </p>
                <p className="truncate text-xs text-slate-400">
                  {item.direction === 'income'
                    ? 'Ingreso'
                    : item.direction === 'both'
                      ? 'Gasto e ingreso'
                      : 'Gasto'}{' '}
                  · {item.is_default ? 'Universal' : 'Personalizada'}
                </p>
              </div>
              {filter === 'active' ? (
                <>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Editar ${item.name}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActive(item, false)}
                    aria-label={`Archivar ${item.name}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setActive(item, true)}
                  aria-label={`Restaurar ${item.name}`}
                  className="rounded-md p-1.5 text-emerald-300 hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {!search.trim() && visibleItems.length > COLLAPSED_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="w-full rounded-lg py-1.5 text-xs font-semibold text-emerald-300 hover:bg-slate-800/60"
        >
          {expanded
            ? 'Mostrar menos'
            : `Ver las ${visibleItems.length - COLLAPSED_COUNT} restantes`}
        </button>
      )}
      <p className="text-xs leading-4 text-slate-400">
        Archivar o renombrar no cambia tus movimientos ni presupuestos.
      </p>
    </div>
  )
}
