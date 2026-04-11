import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (!isSupabaseConfigured) {
      setError('Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env, then restart npm start.')
      return
    }

    setLoading(true)

    if (isLogin) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError(error.message)
    } else {
      const trimmedName = name.trim()
      if (!trimmedName) {
        setError('Enter your name to create an account.')
        setLoading(false)
        return
      }

      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: trimmedName,
            full_name: trimmedName,
          },
        },
      })
      if (error) {
        setError(error.message)
      } else {
        setMessage('Check your email to confirm your account.')
      }
    }

    setLoading(false)
  }

  return (
    <div className="app" style={{ gridTemplateColumns: '1fr' }}>
      <main className="content" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <div style={{ width: '100%', maxWidth: '440px' }}>
          <div className="section-heading" style={{ textAlign: 'center' }}>
            <p className="eyebrow">Authentication</p>
            <h2 style={{ fontSize: '2rem' }}>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
            {!isSupabaseConfigured && (
              <p style={{ color: 'var(--muted)', marginTop: '8px' }}>
                Supabase credentials are needed before sign in can work.
              </p>
            )}
          </div>

          <form className="auth-card" onSubmit={handleSubmit}>
            <div className="auth-tabs">
              <button
                type="button"
                className={isLogin ? 'active' : ''}
                onClick={() => { setIsLogin(true); setError(null); setMessage(null) }}
              >
                Log in
              </button>
              <button
                type="button"
                className={!isLogin ? 'active' : ''}
                onClick={() => { setIsLogin(false); setError(null); setMessage(null) }}
              >
                Sign up
              </button>
            </div>

            {!isLogin && (
              <label>
                Name
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Ramirez"
                  required
                />
              </label>
            )}

            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
              />
            </label>

            {error && <p style={{ color: 'var(--rose)', fontSize: '0.9rem' }}>{error}</p>}
            {message && <p style={{ color: 'var(--blue)', fontSize: '0.9rem' }}>{message}</p>}

            <button type="submit" className="primary-btn full" disabled={loading}>
              {loading ? 'Please wait...' : isLogin ? 'Log In' : 'Create Account'}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: '16px', color: 'var(--muted)', fontSize: '0.9rem' }}>
            <button
              onClick={() => navigate('/')}
              style={{ background: 'none', border: 'none', color: 'var(--blue)', cursor: 'pointer', font: 'inherit' }}
            >
              Back to home
            </button>
          </p>
        </div>
      </main>
    </div>
  )
}
