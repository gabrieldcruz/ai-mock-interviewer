import { useState, useEffect } from 'react'
import { supabase } from './supabase'

export function useResume() {
  const [resume, setResume] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function fetch() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || cancelled) {
        setLoading(false)
        return
      }

      const { data } = await supabase
        .from('profiles')
        .select('resume_json')
        .eq('user_id', session.user.id)
        .single()

      if (!cancelled) {
        setResume(data?.resume_json ?? null)
        setLoading(false)
      }
    }

    fetch()
    return () => { cancelled = true }
  }, [])

  return { resume, loading }
}
