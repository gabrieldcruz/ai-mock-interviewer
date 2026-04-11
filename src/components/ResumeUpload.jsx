import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

const RESUME_BUCKET = 'resumes'

function getResumePath(userId) {
  return `${userId}/resume.pdf`
}

export default function ResumeUpload({ userId, onSaved, resumeFile }) {
  const [file, setFile] = useState(null)
  const [localFileUrl, setLocalFileUrl] = useState('')
  const [storedFileUrl, setStoredFileUrl] = useState('')
  const [storedFile, setStoredFile] = useState(resumeFile || null)
  const [previewError, setPreviewError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const canvasRef = useRef(null)
  const fileInputRef = useRef(null)
  const previewUrl = localFileUrl || storedFileUrl

  useEffect(() => {
    if (!file) {
      setLocalFileUrl('')
      return
    }

    const objectUrl = URL.createObjectURL(file)
    setLocalFileUrl(objectUrl)

    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  useEffect(() => {
    setStoredFile(resumeFile || null)
  }, [resumeFile])

  useEffect(() => {
    let cancelled = false

    async function loadStoredResumeUrl() {
      if (!storedFile?.path) {
        setStoredFileUrl('')
        return
      }

      const { data, error: signedUrlError } = await supabase
        .storage
        .from(RESUME_BUCKET)
        .createSignedUrl(storedFile.path, 60 * 60)

      if (!cancelled) {
        setStoredFileUrl(signedUrlError ? '' : data?.signedUrl || '')
      }
    }

    loadStoredResumeUrl()

    return () => {
      cancelled = true
    }
  }, [storedFile?.path])

  useEffect(() => {
    let cancelled = false
    let renderTask = null

    async function renderPdfPreview() {
      if (!previewUrl || !canvasRef.current) return

      setPreviewError('')

      try {
        const [pdfjs, worker] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.mjs?url'),
        ])
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default

        const pdf = await pdfjs.getDocument(previewUrl).promise
        if (cancelled) return

        const page = await pdf.getPage(1)
        if (cancelled) return

        const viewport = page.getViewport({ scale: 1.6 })
        const canvas = canvasRef.current
        const context = canvas.getContext('2d')
        canvas.width = viewport.width
        canvas.height = viewport.height

        renderTask = page.render({ canvasContext: context, viewport })
        await renderTask.promise
        pdf.destroy()
      } catch {
        if (!cancelled) {
          setPreviewError('This PDF could not be rendered as an image preview.')
        }
      }
    }

    renderPdfPreview()

    return () => {
      cancelled = true
      if (renderTask) renderTask.cancel()
    }
  }, [previewUrl])

  async function handleFileSelected(selectedFile) {
    if (!selectedFile) return

    setFile(selectedFile)

    setLoading(true)
    setError(null)
    setSaved(false)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const res = await fetch('http://localhost:8000/parse-resume', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        throw new Error(`Parse failed: ${res.statusText}`)
      }

      const data = await res.json()
      const resumePath = getResumePath(userId)
      const { error: storageError } = await supabase
        .storage
        .from(RESUME_BUCKET)
        .upload(resumePath, selectedFile, {
          cacheControl: '3600',
          contentType: selectedFile.type || 'application/pdf',
          upsert: true,
        })

      if (storageError) throw storageError

      const resumeFile = {
        bucket: RESUME_BUCKET,
        path: resumePath,
        name: selectedFile.name,
        type: selectedFile.type || 'application/pdf',
        size: selectedFile.size,
        uploaded_at: new Date().toISOString(),
      }

      const { error: dbError } = await supabase
        .from('profiles')
        .upsert({
          user_id: userId,
          resume_json: data,
          resume_file: resumeFile,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' })

      if (dbError) throw dbError
      setStoredFile(resumeFile)
      setSaved(true)
      if (onSaved) onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleUploadClick() {
    fileInputRef.current?.click()
  }

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0] || null
    event.target.value = ''
    handleFileSelected(selectedFile)
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <button
        type="button"
        className="primary-btn full"
        onClick={handleUploadClick}
        disabled={loading}
      >
        {loading ? 'Parsing resume...' : 'Upload & Parse'}
      </button>

      {error && (
        <p style={{ color: 'var(--rose)', marginTop: '12px', fontSize: '0.9rem' }}>{error}</p>
      )}

      {saved && (
        <p style={{ color: 'var(--blue)', marginTop: '12px', fontSize: '0.9rem' }}>Resume parsed and saved!</p>
      )}

      {previewUrl && (
        <div className="uploaded-resume-file">
          {previewError && <p className="status-message error">{previewError}</p>}
          <canvas ref={canvasRef} aria-label="Uploaded resume preview" />
        </div>
      )}
    </div>
  )
}
