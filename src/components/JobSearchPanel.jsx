import { useEffect, useMemo, useRef, useState } from 'react'
import { searchJobs } from '../lib/searchJobs'

const STOP_WORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'that', 'this', 'you', 'your', 'our',
  'are', 'will', 'job', 'role', 'work', 'team', 'have', 'has', 'using', 'use',
  'all', 'any', 'can', 'may', 'must', 'about', 'into', 'within', 'across',
])

function unique(items) {
  return [...new Set(items.filter(Boolean).map(item => String(item).trim()).filter(Boolean))]
}

function tokenize(value) {
  return unique(
    String(value || '')
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter(token => token.length > 2 && !STOP_WORDS.has(token))
  )
}

function flattenSkills(skills) {
  if (!skills || typeof skills !== 'object') return []

  return unique(
    Object.values(skills)
      .flatMap(value => Array.isArray(value) ? value : [value])
      .flatMap(value => String(value).split(/[,/|]/))
  )
}

function collectProfileSignals(profile) {
  const onboarding = profile?.onboarding || {}
  const resume = profile?.resume_json || {}
  const roles = unique(onboarding.target_roles || [])
  const industries = unique(onboarding.target_industries || [])
  const companies = unique(onboarding.target_companies || [])
  const skills = flattenSkills(resume.skills)
  const experienceTitles = unique((resume.experience || []).map(item => item.title))
  const projectTech = unique((resume.projects || []).flatMap(item => item.technologies || []))

  return {
    roles,
    industries,
    companies,
    skills,
    experienceTitles,
    projectTech,
    keywords: unique([...roles, ...industries, ...skills, ...experienceTitles, ...projectTech]),
  }
}

function buildJobSearchProfile(profile) {
  const { roles, industries, companies, skills, experienceTitles, projectTech } = collectProfileSignals(profile)
  const signals = unique([...skills, ...projectTech]).slice(0, 2)
  const primaryIndustry = industries[0]
  const primaryRole = roles[0] || experienceTitles[0]
  const primaryCompany = companies[0]
  const fallbackRole = primaryRole || 'entry level'
  const queries = unique([
    unique([fallbackRole, primaryIndustry].filter(Boolean)).join(' '),
    unique([fallbackRole, ...signals].filter(Boolean)).join(' '),
    unique([fallbackRole, primaryCompany].filter(Boolean)).join(' '),
    fallbackRole,
    primaryIndustry ? `${primaryIndustry} jobs` : '',
    signals.length ? `entry level ${signals[0]}` : '',
    'entry level jobs',
  ])

  const displayQuery = unique([
    fallbackRole,
    primaryIndustry,
    primaryCompany,
    ...signals,
  ]).join(' ')

  return {
    displayQuery,
    queries,
  }
}

function formatValue(value) {
  if (value === null || value === undefined || value === '') return ''
  if (Array.isArray(value)) return value.filter(Boolean).map(formatValue).filter(Boolean).join(', ')
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, item]) => {
        const formatted = formatValue(item)
        return formatted ? `${key}: ${formatted}` : ''
      })
      .filter(Boolean)
      .join(' | ')
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

function getJobText(job) {
  return [
    job.title,
    job.employer,
    job.location,
    job.employmentType,
    job.description,
    formatValue(job.requiredSkills),
    formatValue(job.requiredExperience),
    formatValue(job.requiredEducation),
    formatValue(job.highlights),
  ].join(' ')
}

function getConfidence(job, profile) {
  const signals = collectProfileSignals(profile)
  const jobText = getJobText(job).toLowerCase()
  const jobTokens = new Set(tokenize(jobText))
  const matchedSkills = signals.skills.filter(skill => jobText.includes(skill.toLowerCase()))
  const matchedTech = signals.projectTech.filter(tech => jobText.includes(tech.toLowerCase()))
  const matchedRoles = signals.roles.filter(role => jobText.includes(role.toLowerCase()))
  const matchedIndustries = signals.industries.filter(industry => jobText.includes(industry.toLowerCase()))
  const resumeTokens = tokenize(signals.keywords.join(' '))
  const tokenMatches = resumeTokens.filter(token => jobTokens.has(token))
  const matchedKeywords = unique([
    ...matchedRoles,
    ...matchedIndustries,
    ...matchedSkills,
    ...matchedTech,
    ...tokenMatches.slice(0, 8),
  ]).slice(0, 10)

  const score = Math.min(98, Math.max(12,
    24
    + Math.min(24, matchedRoles.length * 12)
    + Math.min(12, matchedIndustries.length * 8)
    + Math.min(30, unique([...matchedSkills, ...matchedTech]).length * 6)
    + Math.min(18, tokenMatches.length * 3)
  ))

  let label = 'Emerging match'
  if (score >= 82) label = 'Strong match'
  else if (score >= 64) label = 'Good match'
  else if (score >= 45) label = 'Possible match'

  return {
    score,
    label,
    matchedKeywords,
  }
}

function getSalaryText(salary) {
  if (!salary || (!salary.min && !salary.max)) return ''
  const currency = salary.currency || 'USD'
  const period = salary.period ? ` / ${salary.period.toLowerCase()}` : ''
  const min = salary.min ? `${currency} ${salary.min.toLocaleString()}` : ''
  const max = salary.max ? `${currency} ${salary.max.toLocaleString()}` : ''
  return [min, max].filter(Boolean).join(' - ') + period
}

function DetailRow({ label, value }) {
  const formatted = formatValue(value)
  if (!formatted) return null

  return (
    <div className="job-detail-row">
      <span>{label}</span>
      <p>{formatted}</p>
    </div>
  )
}

function ConfidenceMeter({ confidence }) {
  return (
    <div className="confidence-meter" style={{ '--match-score': `${confidence.score}%` }}>
      <div>
        <span>Confidence meter</span>
        <strong>{confidence.score}%</strong>
      </div>
      <div className="confidence-track">
        <i />
      </div>
      <p>{confidence.label}</p>
      {confidence.matchedKeywords.length > 0 && (
        <div className="match-keywords">
          {confidence.matchedKeywords.map(keyword => <span key={keyword}>{keyword}</span>)}
        </div>
      )}
    </div>
  )
}

export default function JobSearchPanel({ profile }) {
  const searchProfile = useMemo(() => buildJobSearchProfile(profile), [profile])
  const [jobs, setJobs] = useState([])
  const [selectedJobIndex, setSelectedJobIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [activeQuery, setActiveQuery] = useState('')
  const lastAutoSearch = useRef('')

  async function runSearch(queries) {
    const searchQueries = unique(queries)
    if (!searchQueries.length) return

    lastAutoSearch.current = searchQueries.join('|')
    setLoading(true)
    setError('')
    setJobs([])

    try {
      let lastResults = []
      let lastQuery = searchQueries[0]

      for (const query of searchQueries) {
        const results = await searchJobs({
          query,
          location: 'United States',
          page: 1,
          numPages: 3,
          employmentTypes: ['FULLTIME', 'PARTTIME', 'INTERN'],
        })

        lastResults = results
        lastQuery = query

        if (results.length > 0) break
      }

      const rankedResults = [...lastResults].sort(
        (a, b) => getConfidence(b, profile).score - getConfidence(a, profile).score
      )

      setJobs(rankedResults)
      setActiveQuery(lastQuery)
      setSelectedJobIndex(0)
    } catch (err) {
      setJobs([])
      setError(err instanceof Error ? err.message : 'Unable to search jobs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const queryKey = searchProfile.queries.join('|')
    if (!queryKey || lastAutoSearch.current === queryKey) return

    runSearch(searchProfile.queries)
  }, [searchProfile.queries])

  const selectedJob = jobs[selectedJobIndex]
  const selectedConfidence = selectedJob ? getConfidence(selectedJob, profile) : null

  return (
    <section className="job-search-panel" aria-label="Suggested jobs">
      {searchProfile.displayQuery && (
        <div className="job-auto-summary">
          <div>
            <p className="eyebrow">Automatic job matches</p>
            <h3>{activeQuery || searchProfile.displayQuery}</h3>
            <p>Jobs are loaded automatically from your selected interests and resume details.</p>
          </div>
        </div>
      )}

      {error && <p className="status-message error">{error}</p>}
      {loading && <p className="status-message">Finding jobs from your interests...</p>}
      {!loading && !error && jobs.length === 0 && (
        <p className="status-message">
          {searchProfile.queries.length > 0
            ? 'No jobs came back for your current interests yet.'
            : 'Upload a resume and finish onboarding to get automatic suggestions.'}
        </p>
      )}

      {jobs.length > 0 && (
        <div className="job-recommendation-layout">
          <div className="job-list" aria-label="Recommended jobs">
            {jobs.map((job, index) => {
              const jobLocation = job.location || [job.city, job.state, job.country].filter(Boolean).join(', ')
              const key = job.id || `${job.title}-${job.employer}-${index}`
              const confidence = getConfidence(job, profile)

              return (
                <button
                  type="button"
                  className={`job-card job-select-card ${index === selectedJobIndex ? 'active' : ''}`}
                  key={key}
                  onClick={() => setSelectedJobIndex(index)}
                >
                  <div>
                    <h3>{job.title || 'Untitled role'}</h3>
                    <p>{job.employer || 'Employer unavailable'}</p>
                  </div>

                  {jobLocation && <p>{jobLocation}</p>}
                  <div className="job-card-meta">
                    {job.employmentType && <strong>{job.employmentType}</strong>}
                    {job.isRemote && <strong>Remote</strong>}
                    <span>{confidence.score}% match</span>
                  </div>
                </button>
              )
            })}
          </div>

          {selectedJob && (
            <article className="job-detail-panel">
              <header className="job-detail-header">
                {selectedJob.employerLogo && (
                  <img src={selectedJob.employerLogo} alt="" />
                )}
                <div>
                  <p className="eyebrow">{selectedJob.employer || 'Employer unavailable'}</p>
                  <h3>{selectedJob.title || 'Untitled role'}</h3>
                  <p>{selectedJob.location || [selectedJob.city, selectedJob.state, selectedJob.country].filter(Boolean).join(', ')}</p>
                </div>
              </header>

              <ConfidenceMeter confidence={selectedConfidence} />

              <div className="job-detail-actions">
                {selectedJob.applyLink && (
                  <a className="primary-btn" href={selectedJob.applyLink} target="_blank" rel="noreferrer">
                    Apply
                  </a>
                )}
                {selectedJob.employerWebsite && (
                  <a className="secondary-btn" href={selectedJob.employerWebsite} target="_blank" rel="noreferrer">
                    Company Site
                  </a>
                )}
              </div>

              <div className="job-detail-section">
                <h4>Details</h4>
                <DetailRow label="Employment" value={selectedJob.employmentType} />
                <DetailRow label="Remote" value={selectedJob.isRemote} />
                <DetailRow label="Posted" value={selectedJob.postedAt ? new Date(selectedJob.postedAt).toLocaleDateString() : ''} />
                <DetailRow label="Publisher" value={selectedJob.publisher} />
                <DetailRow label="Salary" value={getSalaryText(selectedJob.salary)} />
                <DetailRow label="Benefits" value={selectedJob.benefits} />
                <DetailRow label="Required Experience" value={selectedJob.requiredExperience} />
                <DetailRow label="Required Education" value={selectedJob.requiredEducation} />
                <DetailRow label="Required Skills" value={selectedJob.requiredSkills} />
              </div>

              {selectedJob.highlights && Object.keys(selectedJob.highlights).length > 0 && (
                <div className="job-detail-section">
                  <h4>Highlights</h4>
                  {Object.entries(selectedJob.highlights).map(([key, value]) => (
                    <DetailRow key={key} label={key.replaceAll('_', ' ')} value={value} />
                  ))}
                </div>
              )}

              {selectedJob.description && (
                <div className="job-detail-section">
                  <h4>Description</h4>
                  <p>{selectedJob.description}</p>
                </div>
              )}

              {selectedJob.applyOptions?.length > 0 && (
                <div className="job-detail-section">
                  <h4>Apply Options</h4>
                  {selectedJob.applyOptions.map((option, index) => (
                    <DetailRow key={`${formatValue(option)}-${index}`} label={`Option ${index + 1}`} value={option} />
                  ))}
                </div>
              )}
            </article>
          )}
        </div>
      )}
    </section>
  )
}
