import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import AnimatedLogo from '@/components/ui/AnimatedLogo'
import { supabase } from '@/lib/supabase'
import { GastosProvider } from '@/contexts/GastosContext'
import Layout from '@/components/layout/Layout'
import LandingPage from '@/components/auth/LandingPage'
import AppLoginScreen from '@/components/auth/AppLoginScreen'
import NotificationCaptureSync from '@/components/NotificationCaptureSync'
import NativeReminderSync from '@/components/NativeReminderSync'
import FcmPushSync from '@/components/FcmPushSync'
import FirstLoginPermissions from '@/components/FirstLoginPermissions'
import FirstLoginWebSetup from '@/components/FirstLoginWebSetup'
import { queryClient } from '@/lib/query-client'
import { revokeBrowserPush } from '@/lib/web-push-setup'
import { clearDeviceStateAfterSignOut } from '@/lib/sign-out-cleanup'
import FirstStepsSetup from '@/components/FirstStepsSetup'
import IntroOnboarding from '@/components/onboarding/IntroOnboarding'
import { introDone } from '@/lib/intro-onboarding'

const AuthContext = createContext(null)
const LocalCaptures = registerPlugin('LocalCaptures')

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (error) console.error('No se pudo recuperar la sesión:', error)
      setSession(data?.session || null)
      setLoading(false)
    })

    let currentUserId = null
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const nextUserId = nextSession?.user?.id || null
      // Cached financial data belongs to one account: drop it whenever the session ends or
      // a different person signs in on this tab.
      if (
        event === 'SIGNED_OUT' ||
        (currentUserId && nextUserId && nextUserId !== currentUserId)
      )
        queryClient.clear()
      if (nextUserId) currentUserId = nextUserId
      else if (event === 'SIGNED_OUT') currentUserId = null
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      alive = false
      subscription.unsubscribe()
    }
  }, [])

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      loading,
      signIn: (email, password) =>
        supabase.auth.signInWithPassword({ email, password }),
      signUp: (email, password) =>
        supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        }),
      signInWithGoogle: async () => {
        if (Capacitor.getPlatform() === 'android') {
          const { idToken, nonce } = await LocalCaptures.signInWithGoogle()
          if (!idToken || !nonce)
            throw new Error('Google no devolvió un token de acceso.')
          return supabase.auth.signInWithIdToken({
            provider: 'google',
            token: idToken,
            nonce,
          })
        }
        return supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        })
      },
      signOut: async () => {
        if (Capacitor.getPlatform() !== 'android') {
          // Remove this browser's push subscription while the session can still delete it.
          await revokeBrowserPush().catch((error) =>
            console.warn(
              'No se pudo retirar la suscripción de avisos:',
              error?.message,
            ),
          )
        } else {
          const {
            data: { user },
          } = await supabase.auth.getUser()
          if (user) {
            const { error } = await supabase
              .from('fcm_push_tokens')
              .delete()
              .eq('user_id', user.id)
            if (error)
              console.warn(
                'No se pudo retirar el token FCM al cerrar sesión:',
                error.message,
              )
          }
        }
        const result = await supabase.auth.signOut()
        await clearDeviceStateAfterSignOut()
        return result
      },
    }),
    [session, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return value
}

function AuthScreen() {
  const { signIn, signUp, signInWithGoogle } = useAuth()
  // En la APK, la primera vez sale la presentación; después, el acceso.
  // En desarrollo, `?intro` la muestra también en el navegador.
  const native = Capacitor.isNativePlatform()
  const previewIntro =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('intro')
  const [showIntro, setShowIntro] = useState(
    () => previewIntro || (native && !introDone()),
  )
  const [initialMode, setInitialMode] = useState('signin')
  if (showIntro) {
    return (
      <IntroOnboarding
        onFinish={(mode) => {
          setInitialMode(mode)
          setShowIntro(false)
        }}
      />
    )
  }
  if (native || previewIntro) {
    return (
      <AppLoginScreen
        signIn={signIn}
        signUp={signUp}
        signInWithGoogle={signInWithGoogle}
        initialMode={initialMode}
      />
    )
  }
  return (
    <LandingPage
      signIn={signIn}
      signUp={signUp}
      signInWithGoogle={signInWithGoogle}
    />
  )
}

function AuthenticatedFinanceApp() {
  const { user, signOut } = useAuth()
  const [profileReady, setProfileReady] = useState(false)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    let alive = true
    setProfileReady(false)
    setProfileError('')

    async function initializeProfile() {
      // The auth.users trigger creates profiles and seeds the default catalogue.
      // The client performs only a lightweight readiness check; it never
      // races other devices to create categories during each sign-in.
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', user.id)
        .maybeSingle()
      if (profileError) throw profileError
      if (!profile?.id) {
        throw new Error(
          'Tu perfil todavía no está preparado. Cierra sesión e inténtalo de nuevo.',
        )
      }
    }
    initializeProfile()
      .then(() => {
        if (alive) setProfileReady(true)
      })
      .catch((error) => {
        if (alive)
          setProfileError(
            'No se pudo preparar tu perfil y las categorías: ' + error.message,
          )
      })

    return () => {
      alive = false
    }
  }, [user.id])

  if (profileError) {
    return (
      <main className="min-h-screen bg-slate-950 p-8 text-center text-red-300">
        <p>{profileError}</p>
        <button
          onClick={() => signOut()}
          className="mt-4 rounded-lg bg-slate-800 px-4 py-2 text-white"
        >
          Cerrar sesión
        </button>
      </main>
    )
  }

  if (!profileReady) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-slate-950 text-sm text-slate-400">
        <AnimatedLogo size={72} pulse />
        <p role="status">Preparando tu espacio en Finanzas…</p>
      </main>
    )
  }

  return (
    <GastosProvider>
      <NotificationCaptureSync />
      <NativeReminderSync />
      <FcmPushSync userId={user.id} />
      <FirstLoginPermissions userId={user.id} />
      <FirstLoginWebSetup userId={user.id} />
      <FirstStepsSetup userId={user.id} />
      <div className="relative">
        <Layout onSignOut={() => signOut()} />
      </div>
    </GastosProvider>
  )
}

export function AuthGate() {
  const { user, loading } = useAuth()
  if (loading)
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-slate-950 text-sm text-slate-400">
        <AnimatedLogo size={72} pulse />
        <p role="status">Comprobando sesión…</p>
      </main>
    )
  return user ? <AuthenticatedFinanceApp /> : <AuthScreen />
}
