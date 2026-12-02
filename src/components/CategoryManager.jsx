import { useEffect, useMemo, useState } from 'react'
import {
  Archive, BookOpen, Briefcase, Calendar, Car, Check, CircleDollarSign, Coins,
  Gamepad2, Gift, Heart, Home, Loader2, MoreHorizontal, Package, PawPrint,
  Pencil, Plane, Plus, Receipt, RefreshCw, Repeat, Shield, Shirt, ShoppingCart,
  Smartphone, Tag, TrendingUp, Truck, Utensils, User, Wallet, Wifi, X, Zap,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { normalizeCategoryName } from '@/lib/category-utils'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'

const ICONS = {
  house: Home, 'shopping-basket': ShoppingCart, 'car-front': Car, 'heart-pulse': Heart,
  'graduation-cap': BookOpen, shirt: Shirt, utensils: Utensils, 'gamepad-2': Gamepad2,
  zap: Zap, smartphone: Smartphone, repeat: Repeat, 'shield-check': Shield, wallet: Wallet,
  'user-round': User, plane: Plane, 'paw-print': PawPrint, receipt: Receipt, package: Package,
  briefcase: Briefcase, 'calendar-clock': Calendar, 'hand-coins': Coins, 'hand-heart': Heart,
  tag: Tag, 'refresh-ccw': RefreshCw, gift: Gift, 'trending-up': TrendingUp,
  'plus-circle': CircleDollarSign, wifi: Wifi, truck: Truck, more: MoreHorizontal,
}
const ICON_OPTIONS = [
  ['house', 'Vivienda'], ['shopping-basket', 'Compra'], ['car-front', 'Vehículo'],
  ['heart-pulse', 'Salud'], ['graduation-cap', 'Educación'], ['shirt', 'Ropa'],
  ['utensils', 'Restaurantes'], ['gamepad-2', 'Ocio'], ['zap', 'Suministros'],
  ['smartphone', 'Tecnología'], ['repeat', 'Suscripción'], ['shield-check', 'Seguro'],
  ['wallet', 'Finanzas'], ['user-round', 'Personal'], ['plane', 'Viajes'],
  ['paw-print', 'Mascotas'], ['receipt', 'Impuestos'], ['package', 'Otros'],
  ['briefcase', 'Trabajo'], ['calendar-clock', 'Calendario'], ['hand-coins', 'Dinero'],
  ['hand-heart', 'Ayudas'], ['tag', 'Ventas'], ['refresh-ccw', 'Devoluciones'],
  ['gift', 'Regalo'], ['trending-up', 'Inversión'], ['plus-circle', 'Adicional'],
]
const COLORS = ['#34d399', '#60a5fa', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c', '#2dd4bf', '#818cf8', '#f87171', '#94a3b8']
const EMPTY_FORM = { name: '', direction: 'expense', iconKey: 'tag', colorHex: '#64748b' }

function CategoryIcon({ name, color, size = 18 }) {
  const Icon = ICONS[name] || Tag
  return <Icon size={size} style={{ color: color || '#94a3b8' }} strokeWidth={1.9} />
}

export default function CategoryManager() {
  const { user } = useAuth()
  const confirm = useConfirmationDialog()
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('active')
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = async () => {
    if (!user?.id) return
    setLoading(true)
    setError('')
    const { data, error: loadError } = await supabase.from('categories')
      .select('id, name, direction, is_active, is_default, icon_key, color_hex')
      .eq('user_id', user.id)
      .order('name', { ascending: true })
    if (loadError) setError(loadError.message || 'No se pudieron cargar tus categorías.')
    else setItems(data || [])
    setLoading(false)
  }

  useEffect(() => { void load() }, [user?.id])

  const visibleItems = useMemo(() => items.filter((item) =>
    filter === 'archived' ? !item.is_active : item.is_active
  ), [items, filter])

  const openNew = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setNotice('')
    setError('')
    setShowForm(true)
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setForm({ name: item.name || '', direction: item.direction || 'expense',
      iconKey: item.icon_key || 'tag', colorHex: item.color_hex || '#64748b' })
    setNotice('')
    setError('')
    setShowForm(true)
  }

  const save = async (event) => {
    event.preventDefault()
    if (saving) return
    const name = String(form.name || '').normalize('NFKC').trim().replace(/\s+/g, ' ')
    if (name.length < 2 || name.length > 60) {
      setError('El nombre debe tener entre 2 y 60 caracteres.')
      return
    }
    const duplicate = items.find((item) =>
      normalizeCategoryName(item.name) === normalizeCategoryName(name) && item.id !== editingId
    )
    if (duplicate) {
      setError('Ya existe una categoría con ese nombre. Recupera la archivada o edita la existente.')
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
      name, direction: form.direction, icon_key: form.iconKey, color_hex: form.colorHex,
      ...(original && original.name !== name ? { is_default: false } : {}),
    }
    const query = editingId
      ? supabase.from('categories').update(patch).eq('id', editingId).eq('user_id', user.id)
      : supabase.from('categories').insert({
          user_id: user.id, ...patch, is_active: true, is_default: false,
        })
    const { error: saveError } = await query
    setSaving(false)
    if (saveError) {
      setError(saveError.code === '23505' ? 'Ya existe una categoría con ese nombre.' :
        (saveError.message || 'No se pudo guardar la categoría.'))
      return
    }
    setShowForm(false)
    setNotice(editingId ? 'Categoría actualizada.' : 'Categoría personalizada creada.')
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
    const { error: updateError } = await supabase.from('categories')
      .update({ is_active: active }).eq('id', item.id).eq('user_id', user.id)
    if (updateError) setError(updateError.message || 'No se pudo actualizar la categoría.')
    else {
      setError('')
      setNotice(active ? 'Categoría restaurada.' : 'Categoría archivada; sus referencias históricas siguen intactas.')
      await load()
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-emerald-300" />
            <h2 className="text-base font-semibold text-slate-100">Mis categorías</h2>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            El catálogo universal viene preparado para todos. Aquí puedes añadir, personalizar o archivar tus categorías.
          </p>
        </div>
        <button type="button" onClick={openNew} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
          <Plus className="h-4 w-4" /> Nueva categoría
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter('active')} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter === 'active' ? 'bg-slate-700 text-white' : 'bg-slate-800/70 text-slate-400'}`}>Activas</button>
        <button type="button" onClick={() => setFilter('archived')} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter === 'archived' ? 'bg-slate-700 text-white' : 'bg-slate-800/70 text-slate-400'}`}>Archivadas</button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{notice}</p>}
      {showForm && (
        <form onSubmit={save} className="space-y-3 rounded-2xl border border-slate-700 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">{editingId ? 'Editar categoría' : 'Crear categoría'}</h3>
            <button type="button" onClick={() => setShowForm(false)} aria-label="Cerrar formulario" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
          <label className="block text-xs font-medium text-slate-300">Nombre
            <input autoFocus maxLength={60} required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Ej. Bicicleta, Mascotas, Ahorro…" className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-300">Tipo
              <select value={form.direction} onChange={(event) => setForm((current) => ({ ...current, direction: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white">
                <option value="expense">Gasto</option><option value="income">Ingreso</option><option value="both">Gasto e ingreso</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-300">Icono
              <select value={form.iconKey} onChange={(event) => setForm((current) => ({ ...current, iconKey: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white">
                {ICON_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-300">Color</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLORS.map((color) => (
                <button key={color} type="button" onClick={() => setForm((current) => ({ ...current, colorHex: color }))} aria-label={`Elegir color ${color}`} aria-pressed={form.colorHex === color} className={`h-8 w-8 rounded-full border-2 ${form.colorHex === color ? 'border-white ring-2 ring-emerald-400/50' : 'border-transparent'}`} style={{ backgroundColor: color }} />
              ))}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300">Cancelar</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving ? 'Guardando…' : 'Guardar categoría'}
            </button>
          </div>
        </form>
      )}
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Cargando categorías…</div>
      ) : visibleItems.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-500">
          {filter === 'archived' ? 'No tienes categorías archivadas.' : 'No hay categorías activas.'}
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {visibleItems.map((item) => (
            <article key={item.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800"><CategoryIcon name={item.icon_key} color={item.color_hex} size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-100">{item.name}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">{item.direction === 'income' ? 'Ingreso' : item.direction === 'both' ? 'Gasto e ingreso' : 'Gasto'}{item.is_default ? ' · Universal' : ' · Personalizada'}</p>
              </div>
              {filter === 'active' ? (
                <>
                  <button type="button" onClick={() => openEdit(item)} aria-label={`Editar ${item.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setActive(item, false)} aria-label={`Archivar ${item.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-rose-300"><Archive className="h-4 w-4" /></button>
                </>
              ) : (
                <button type="button" onClick={() => setActive(item, true)} aria-label={`Restaurar ${item.name}`} className="rounded-lg p-2 text-emerald-300 hover:bg-slate-800"><RefreshCw className="h-4 w-4" /></button>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="text-[10px] leading-5 text-slate-500">
        Archivar no borra movimientos ni presupuestos. Al renombrar una categoría, el nuevo nombre también se mostrará en sus movimientos históricos, pero sus importes y registros no cambian.
      </p>
    </div>
  )
}
