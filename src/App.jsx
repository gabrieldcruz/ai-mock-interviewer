import { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { ProfileProvider, useProfile } from './context/ProfileContext'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import Onboarding from './pages/Onboarding'

function AppRoutes({ session }) {
  const { profile, loading, reload } = useProfile()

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

  return (
    <Routes>
      <Route path="/auth" element={<Navigate to="/dashboard" />} />
      <Route
        path="/onboarding"
        element={
          needsOnboarding
            ? <Onboarding userId={session.user.id} onComplete={reload} />
            : <Navigate to="/dashboard" />
        }
      />
      <Route
        path="/dashboard"
        element={
          needsOnboarding
            ? <Navigate to="/onboarding" />
            : <Dashboard session={session} />
        }
      />
      <Route path="/" element={<Navigate to="/dashboard" />} />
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
        <Route path="/" element={<Landing />} />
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
