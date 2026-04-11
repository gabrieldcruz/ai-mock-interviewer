import { createContext, useContext, useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'

const ProfileContext = createContext(null)

export function ProfileProvider({ session, children }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const userId = session.user.id

  async function fetchProfile({ showLoading = false } = {}) {
    if (showLoading) setLoading(true)

    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .single()

    setProfile(data)
    setLoading(false)
  }

  useEffect(() => {
    fetchProfile({ showLoading: true })
  }, [userId])

  return (
    <ProfileContext.Provider value={{ profile, loading, userId, reload: fetchProfile }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used within ProfileProvider')
  return ctx
}
