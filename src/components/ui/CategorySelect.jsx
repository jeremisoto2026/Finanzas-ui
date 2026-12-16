import FinanceSelect from '@/components/ui/FinanceSelect'
import { useCategoryVisuals } from '@/hooks/useCategoryVisuals'

/**
 * Desplegable de categorías: cada opción muestra el mismo icono y color que la
 * categoría tiene en el resto de la app (Ajustes › Categorías, catálogo por
 * defecto o, si no hay, el que se deduce del nombre).
 */
export default function CategorySelect({ direction = 'expense', ...props }) {
  const visualFor = useCategoryVisuals()
  const optionIcon = (option) => {
    if (!option?.value) return null
    const { Icon, color } = visualFor(option.label, direction)
    return { Icon, color }
  }
  return <FinanceSelect {...props} optionIcon={optionIcon} />
}
