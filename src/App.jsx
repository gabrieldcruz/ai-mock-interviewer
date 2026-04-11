import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { ProfileProvider, useProfile } from './context/ProfileContext'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import Onboarding from './pages/Onboarding'

function getSafeInternalPath(value, fallback = '/dashboard') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return fallback
  }

  return value
}

function AppRoutes({ session }) {
  const { profile, loading, reload } = useProfile()
  const location = useLocation()

  if (loading) {
    return (
      <div className="app" style={{ gridTemplateColumns: '1fr' }}>
        <main className="content" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
          <p style={{ color: 'var(--muted)' }}>Loading...</p>
        </main>
      </div>
    )
  }

  const needsOnboarding = !profile?.onboarding
  const currentPath = `${location.pathname}${location.search}`
  const nextPath = getSafeInternalPath(new URLSearchParams(location.search).get('next'))

  return (
    <Routes>
      <Route
        path="/auth"
        element={
          <Navigate
            to={needsOnboarding ? `/onboarding?next=${encodeURIComponent(nextPath)}` : nextPath}
          />
        }
      />
      <Route path="/" element={<Landing session={session} />} />
      <Route
        path="/onboarding"
        element={
          needsOnboarding
            ? <Onboarding userId={session.user.id} onComplete={reload} />
            : <Navigate to={nextPath} />
        }
      />
      <Route
        path="/dashboard"
        element={
          needsOnboarding
            ? <Navigate to={`/onboarding?next=${encodeURIComponent(currentPath)}`} />
            : <Dashboard session={session} />
        }
      />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  )
}

function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => setSession(session)
    )

    return () => subscription.unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="app" style={{ gridTemplateColumns: '1fr' }}>
        <main className="content" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
          <p style={{ color: 'var(--muted)' }}>Loading...</p>
        </main>
      </div>
    )
  }

  if (!session) {
    return (
      <Routes>
        <Route path="/" element={<Landing session={null} />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    )
  }

  return (
    <ProfileProvider session={session}>
      <AppRoutes session={session} />
    </ProfileProvider>
  )
}

export default App
