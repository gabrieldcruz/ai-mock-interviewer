import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function ResumeUpload({ userId }) {
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [parsed, setParsed] = useState(null)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)

  async function handleUpload(e) {
    e.preventDefault()
    if (!file) return

    setLoading(true)
    setError(null)
    setParsed(null)
    setSaved(false)

    try {
      // 1. Send PDF to FastAPI backend for parsing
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
      setParsed(data)

      // 2. Upsert parsed profile into Supabase
      const { error: dbError } = await supabase
        .from('profiles')
        .upsert({
          user_id: userId,
          resume_json: data,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' })

      if (dbError) throw dbError
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-8">
      <h2 className="text-lg font-semibold mb-4">Upload Your Resume</h2>

      <form onSubmit={handleUpload} className="space-y-4">
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => setFile(e.target.files[0])}
            className="block mx-auto text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 file:cursor-pointer"
          />
          {file && <p className="mt-2 text-sm text-gray-600">{file.name}</p>}
        </div>

        <button
          type="submit"
          disabled={!file || loading}
          className="w-full py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Parsing resume...' : 'Upload & Parse'}
        </button>
      </form>

      {error && (
        <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      {saved && (
        <div className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg text-sm">
          Profile saved to database!
        </div>
      )}

      {parsed && (
        <div className="mt-6">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Parsed Resume JSON</h3>
          <pre className="bg-gray-900 text-green-400 p-4 rounded-lg text-xs overflow-auto max-h-96">
            {JSON.stringify(parsed, null, 2)}
          </pre>
        </div>
      )}
    </div>
  )
}
