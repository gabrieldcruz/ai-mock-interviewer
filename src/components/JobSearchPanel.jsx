import { useState } from 'react'
import { searchJobs } from '../lib/searchJobs'

export default function JobSearchPanel() {
  const [query, setQuery] = useState('software engineer intern')
  const [location, setLocation] = useState('United States')
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')

    try {
      const results = await searchJobs({
        query,
        location,
        page: 1,
      })

      setJobs(results)
    } catch (err) {
      setJobs([])
      setError(err instanceof Error ? err.message : 'Unable to search jobs')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="job-search-panel" aria-label="Job search">
      <form className="job-search-form" onSubmit={handleSubmit}>
        <label>
          Role
          <input
            value={query}
            maxLength={100}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="software engineer intern"
            required
          />
        </label>

        <label>
          Location
          <input
            value={location}
            maxLength={100}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="United States"
          />
        </label>

        <button className="primary-btn" type="submit" disabled={loading}>
          {loading ? 'Searching...' : 'Search jobs'}
        </button>
      </form>

      {error && <p className="status-message error">{error}</p>}
      {loading && <p className="status-message">Finding roles...</p>}
      {!loading && !error && jobs.length === 0 && (
        <p className="status-message">Search for a role to see live job results.</p>
      )}

      {jobs.length > 0 && (
        <div className="job-grid">
          {jobs.map((job, index) => {
            const jobLocation = [job.city, job.state, job.country].filter(Boolean).join(', ')
            const key = `${job.title}-${job.employer}-${index}`

            return (
              <article className="job-card" key={key}>
                <div>
                  <h3>{job.title || 'Untitled role'}</h3>
                  <p>{job.employer || 'Employer unavailable'}</p>
                </div>

                {jobLocation && <p>{jobLocation}</p>}
                {job.employmentType && <strong>{job.employmentType}</strong>}
                {job.description && <p>{job.description.slice(0, 220)}...</p>}

                {job.applyLink && (
                  <a
                    className="secondary-btn"
                    href={job.applyLink}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Apply
                  </a>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
