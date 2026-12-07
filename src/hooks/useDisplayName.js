import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// Nombre de pila del usuario para saludos y el perfil del menú «Más».
export function useDisplayName() {
  const [name, setName] = useState('')
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { data: auth } = await supabase.auth.getUser()
        const user = auth?.user
        if (!user) return
        const { data } = await supabase
          .from('profiles')
          .select('display_name')
          .eq('id', user.id)
          .maybeSingle()
        const raw = String(
          data?.display_name ||
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            '',
        ).trim()
        if (active && raw) setName(raw.split(/\s+/)[0])
      } catch {
        // El nombre es decorativo: sin él se muestra un texto genérico.
      }
    })()
    return () => {
      active = false
    }
  }, [])
  return name
}
