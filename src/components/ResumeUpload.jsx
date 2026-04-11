import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function ResumeUpload({ userId, onSaved }) {
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)

  async function handleUpload(e) {
    e.preventDefault()
    if (!file) return

    setLoading(true)
    setError(null)
    setSaved(false)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('http://localhost:8000/parse-resume', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        throw new Error(`Parse failed: ${res.statusText}`)
      }

      const data = await res.json()

      const { error: dbError } = await supabase
        .from('profiles')
        .upsert({
          user_id: userId,
          resume_json: data,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' })

      if (dbError) throw dbError
      setSaved(true)
      if (onSaved) onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleUpload}>
      <div className="upload-zone" style={{ marginBottom: '16px' }}>
        <input
          type="file"
          accept=".pdf"
          onChange={(e) => setFile(e.target.files[0])}
          style={{ color: 'var(--soft)' }}
        />
        {file && <p style={{ marginTop: '8px', color: 'var(--muted)' }}><strong>{file.name}</strong></p>}
      </div>

      <button
        type="submit"
        className="primary-btn full"
        disabled={!file || loading}
      >
        {loading ? 'Parsing resume...' : 'Upload & Parse'}
      </button>

      {error && (
        <p style={{ color: 'var(--rose)', marginTop: '12px', fontSize: '0.9rem' }}>{error}</p>
      )}

      {saved && (
        <p style={{ color: 'var(--blue)', marginTop: '12px', fontSize: '0.9rem' }}>Resume parsed and saved!</p>
      )}
    </form>
  )
}
