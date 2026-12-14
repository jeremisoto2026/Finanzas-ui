import { useState } from 'react'
import { haptic } from '@/lib/feedback'

/**
 * Estado y acciones del formulario de acceso (entrar, crear cuenta y Google).
 * Lo comparten la página web y la pantalla de acceso de la APK.
 */
export function useAuthForm({
  signIn,
  signUp,
  signInWithGoogle,
  initialMode = 'signin',
}) {
  const [mode, setMode] = useState(
    initialMode === 'signup' ? 'signup' : 'signin',
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setNotice('')
  }

  const fail = (message) => {
    setError(message)
    haptic('error')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!email.trim() || password.length < 8) {
      fail(
        'Introduce un correo válido y una contraseña de al menos 8 caracteres.',
      )
      return
    }

    setBusy(true)
    try {
      const { data, error: authError } =
        mode === 'signin'
          ? await signIn(email.trim(), password)
          : await signUp(email.trim(), password)

      if (authError) throw authError

      if (mode === 'signup' && !data.session) {
        setNotice(
          'Cuenta creada. Revisa tu correo para confirmar la dirección antes de iniciar sesión.',
        )
      } else if (mode === 'signup') {
        setNotice('Cuenta creada correctamente.')
      }
      haptic('success')
    } catch (authError) {
      fail(authError.message || 'No se pudo completar la autenticación.')
    } finally {
      setBusy(false)
    }
  }

  async function continueWithGoogle() {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const { error: authError } = await signInWithGoogle()
      if (authError) throw authError
    } catch (authError) {
      fail(authError.message || 'No se pudo iniciar sesión con Google.')
    } finally {
      setBusy(false)
    }
  }

  return {
    mode,
    changeMode,
    email,
    setEmail,
    password,
    setPassword,
    busy,
    error,
    notice,
    submit,
    continueWithGoogle,
  }
}
