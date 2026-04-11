import { useEffect, useRef, useState } from 'react'
import ResumeUpload from '../../components/ResumeUpload'
import ResumeInsights from '../../components/ResumeInsights'
import { useProfile } from '../../context/ProfileContext'
import { supabase } from '../../lib/supabase'
import { requestApi } from '../../lib/api'
import { INDUSTRIES, INDUSTRY_DATA } from '../../data/industries'

function normalizeList(values) {
  return Array.isArray(values)
    ? values.map((value) => String(value || '').trim()).filter(Boolean)
    : []
}

function arraysEqual(left, right) {
  if (left.length !== right.length) return false

  const leftSorted = [...left].sort()
  const rightSorted = [...right].sort()
  return leftSorted.every((value, index) => value === rightSorted[index])
}

function isAnalysisCurrent(analysis, resume, targetIndustries, targetRoles) {
  if (!analysis || !String(analysis.version || '').startsWith('resume-analyzer-v')) return false

  const fingerprint = analysis.resumeFingerprint || {}
  const expectedExperienceCount = Array.isArray(resume?.experience) ? resume.experience.length : 0
  const expectedProjectCount = Array.isArray(resume?.projects) ? resume.projects.length : 0
  const expectedEducationCount = Array.isArray(resume?.education) ? resume.education.length : 0

  return (
    arraysEqual(normalizeList(analysis.targetIndustries), targetIndustries)
    && arraysEqual(normalizeList(analysis.targetRoles), targetRoles)
    && String(fingerprint.name || '') === String(resume?.name || '')
    && Number(fingerprint.experienceCount || 0) === expectedExperienceCount
    && Number(fingerprint.projectCount || 0) === expectedProjectCount
    && Number(fingerprint.educationCount || 0) === expectedEducationCount
  )
}

export default function ResumeHelper() {
  const { profile, userId, reload } = useProfile()
  const resume = profile?.resume_json
  const resumeFile = profile?.resume_file
  const onboarding = profile?.onboarding || {}
  const storedAnalysis = profile?.resume_analysis || null

  const [analysis, setAnalysis] = useState(storedAnalysis)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const pendingAnalysisKeyRef = useRef('')

  const [localIndustry, setLocalIndustry] = useState('')

  const targetIndustries = localIndustry
    ? [localIndustry]
    : normalizeList(onboarding.target_industries)
  const targetRoles = localIndustry
    ? normalizeList(INDUSTRY_DATA[localIndustry]?.roles || []).slice(0, 3)
    : normalizeList(onboarding.target_roles)
  const targetCompanies = localIndustry
    ? []
    : normalizeList(onboarding.target_companies)

  useEffect(() => {
    setAnalysis(storedAnalysis)
  }, [storedAnalysis])

  const analysisKey = JSON.stringify({
    resumeName: resume?.name || '',
    experienceCount: Array.isArray(resume?.experience) ? resume.experience.length : 0,
    projectCount: Array.isArray(resume?.projects) ? resume.projects.length : 0,
    educationCount: Array.isArray(resume?.education) ? resume.education.length : 0,
    targetIndustries,
    targetRoles,
  })

  const analysisIsStale = Boolean(
    resume && !isAnalysisCurrent(analysis, resume, targetIndustries, targetRoles)
  )

  async function refreshAnalysis({ silent = false } = {}) {
    if (!resume || analysisLoading) return

    if (!silent) {
      setAnalysisError('')
    }

    setAnalysisLoading(true)

    try {
      const nextAnalysis = await requestApi('/resume/analyze', {
        method: 'POST',
        body: {
          resume_json: resume,
          target_industries: targetIndustries,
          target_roles: targetRoles,
          target_companies: targetCompanies,
        },
      })

      const { error } = await supabase
        .from('profiles')
        .upsert({
          user_id: userId,
          resume_analysis: nextAnalysis,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' })

      if (error) throw error

      setAnalysis(nextAnalysis)
      setAnalysisError('')
      reload()
    } catch (err) {
      const message = err?.message || 'Could not analyze this resume right now.'
      setAnalysisError(message)
    } finally {
      setAnalysisLoading(false)
    }
  }

  useEffect(() => {
    if (!resume || !analysisIsStale) return
    if (pendingAnalysisKeyRef.current === analysisKey) return

    pendingAnalysisKeyRef.current = analysisKey

    refreshAnalysis({ silent: true }).finally(() => {
      if (pendingAnalysisKeyRef.current === analysisKey) {
        pendingAnalysisKeyRef.current = ''
      }
    })
  }, [analysisIsStale, analysisKey, resume])

  function handleIndustryChange(industry) {
    setLocalIndustry(industry)
    setAnalysis(null)
  }

  return (
    <>
      <div className="split-heading">
        <div className="tab-page-heading">
          <p className="eyebrow">Resume Helper</p>
          <h2 className="tab-page-title">Upload your resume for industry-specific scoring, keyword suggestions, and peer comparison.</h2>
        </div>
      </div>

      <div className="industry-picker">
        <label className="industry-picker-label">Tailor resume to industry:</label>
        <div className="industry-picker-chips">
          <button
            type="button"
            className={`industry-chip ${!localIndustry ? 'active' : ''}`}
            onClick={() => handleIndustryChange('')}
          >
            From Profile
          </button>
          {INDUSTRIES.map((ind) => (
            <button
              key={ind}
              type="button"
              className={`industry-chip ${localIndustry === ind ? 'active' : ''}`}
              onClick={() => handleIndustryChange(ind)}
            >
              {ind}
            </button>
          ))}
        </div>
      </div>

      <div className="resume-layout" style={{ gridTemplateColumns: resume ? '0.9fr 1.1fr' : '1fr' }}>
        <div>
          <ResumeUpload userId={userId} onSaved={reload} resumeFile={resumeFile} />
        </div>

        {resume && (
          <ResumeInsights
            resume={resume}
            analysis={analysis}
            onboarding={onboarding}
            analysisLoading={analysisLoading}
            analysisError={analysisError}
            onRefresh={() => refreshAnalysis()}
          />
        )}
      </div>
    </>
  )
}
