import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { API_BASE_URL, requestApi } from '../lib/api'

const RESUME_BUCKET = 'resumes'

function getResumePath(userId) {
  return `${userId}/resume.pdf`
}

export default function ResumeUpload({ userId, onSaved, resumeFile, showPreview = true }) {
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
      if ((!previewUrl && !file) || !canvasRef.current) return

      setPreviewError('')

      try {
        const [pdfjs, worker] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.mjs?url'),
        ])
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default

        let pdfData
        if (file) {
          pdfData = new Uint8Array(await file.arrayBuffer())
        } else {
          const response = await fetch(previewUrl)
          if (!response.ok) {
            throw new Error(`Preview fetch failed with status ${response.status}`)
          }
          pdfData = new Uint8Array(await response.arrayBuffer())
        }

        const pdf = await pdfjs.getDocument({ data: pdfData }).promise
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
  }, [file, previewUrl])

  async function handleFileSelected(selectedFile) {
    if (!selectedFile) return
    if (!selectedFile.name?.toLowerCase().endsWith('.pdf')) {
      setError('Please upload a PDF file.')
      return
    }

    setFile(selectedFile)

    setLoading(true)
    setError(null)
    setSaved(false)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const data = await requestApi('/parse-resume', {
        method: 'POST',
        body: formData,
      })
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
          resume_analysis: null,
          resume_file: resumeFile,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' })

      if (dbError) throw dbError
      setStoredFile(resumeFile)
      setSaved(true)
      if (onSaved) onSaved()
    } catch (err) {
      const message = err?.message === 'Failed to fetch'
        ? `Could not reach the resume parser at ${API_BASE_URL}. Make sure the backend is running and try again.`
        : err.message
      setError(message)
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

      <div
        className="resume-drop-zone"
        onClick={handleUploadClick}
        onDragOver={e => { e.preventDefault(); e.stopPropagation() }}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); handleFileSelected(e.dataTransfer.files?.[0]) }}
      >
        {loading ? (
          <p>Parsing resume...</p>
        ) : previewUrl ? (
          <p className="resume-drop-zone-reupload">Click or drag to replace resume</p>
        ) : (
          <>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="12" y1="18" x2="12" y2="12" />
              <polyline points="9 15 12 12 15 15" />
            </svg>
            <p>Click or drag a PDF here</p>
          </>
        )}
      </div>

      {error && (
        <p style={{ color: 'var(--rose)', marginTop: '12px', fontSize: '0.9rem' }}>{error}</p>
      )}

      {saved && (
        <p style={{ color: 'var(--blue)', marginTop: '12px', fontSize: '0.9rem' }}>Resume parsed and saved!</p>
      )}

      {showPreview && previewUrl && (
        <div className="uploaded-resume-file">
          {previewError && <p className="status-message error">{previewError}</p>}
          <canvas ref={canvasRef} aria-label="Uploaded resume preview" />
        </div>
      )}
    </div>
  )
}
