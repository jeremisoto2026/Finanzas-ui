import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { normalizeCategoryName } from '@/lib/category-utils'
import { categoryVisual } from '@/lib/category-icons'

/**
 * Icono y color que el usuario tiene guardados para cada categoría (Ajustes ›
 * Categorías). Se piden una vez y se comparten entre pantallas.
 */
export function useCategoryVisuals() {
  const { user } = useAuth()
  const { data } = useQuery({
    queryKey: ['categories', 'visuals', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from('categories')
        .select('name, icon_key, color_hex')
        .eq('user_id', user.id)
      if (error) throw error
      return new Map(
        (rows || []).map((row) => [
          normalizeCategoryName(row.name),
          { iconKey: row.icon_key, colorHex: row.color_hex },
        ]),
      )
    },
  })
  return (name, direction) => categoryVisual(name, direction, data)
}
