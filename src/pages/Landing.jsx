import { useNavigate } from 'react-router-dom'

function getDashboardPath(tab = 'interview') {
  return tab === 'interview' ? '/dashboard' : `/dashboard?tab=${tab}`
}

function getAuthPath(nextPath) {
  return `/auth?next=${encodeURIComponent(nextPath)}`
}

export default function Landing({ session = null }) {
  const navigate = useNavigate()
  const isSignedIn = Boolean(session)

  function openFeature(tab, { requiresResumeUpload = false } = {}) {
    if (isSignedIn) {
      navigate(getDashboardPath(tab))
      return
    }

    const nextPath = requiresResumeUpload ? getDashboardPath('resume') : getDashboardPath(tab)
    navigate(getAuthPath(nextPath))
  }

  return (
    <div className="app landing-page">
      <header className="app-header landing-header">
        <div className="app-header-main landing-header-main">
          <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('/') }}>
            <span className="brand-mark">IS</span>
            <span>
              <strong>InterviewSim</strong>
              <small>AI Career Prep</small>
            </span>
          </a>

          <div className="top-actions landing-actions">
            {isSignedIn ? (
              <>
                <button className="ghost-btn" onClick={() => navigate('/dashboard')}>Open Dashboard</button>
                <button className="primary-btn" onClick={() => openFeature('resume')}>Upload Resume</button>
              </>
            ) : (
              <>
                <button className="ghost-btn" onClick={() => navigate('/auth')}>Sign In</button>
                <button className="primary-btn" onClick={() => navigate(getAuthPath(getDashboardPath('resume')))}>Get Started</button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="content">
        <section className="page active landing-home" style={{ display: 'block' }}>
          <div className="hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">{isSignedIn ? 'Welcome back' : 'AI career preparation platform'}</p>
              <div className="pill-row">
                <span>Voice AI interviews</span>
                <span>Resume feedback</span>
                <span>Networking</span>
                <span>Job discovery</span>
              </div>
              <h2>Practice interviews, sharpen your resume, and find roles that fit.</h2>
              <p>
                InterviewSim turns your resume, target roles, and job descriptions into realistic
                practice sessions with live feedback, stronger resume suggestions, and clear next steps.
              </p>
              <div className="cta-row">
                <button className="primary-btn" onClick={() => openFeature('interview')}>Launch Interview Room</button>
                <button className="secondary-btn" onClick={() => openFeature('resume', { requiresResumeUpload: true })}>Upload Resume</button>
              </div>
            </div>

            <div className="hero-visual" aria-label="InterviewSim dashboard preview">
              <img
                src="https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=1200&q=80"
                alt="People collaborating around laptops"
              />
              <div className="floating-score">
                <span>Readiness Score</span>
                <strong>86</strong>
                <small>+18 after 3 sessions</small>
              </div>
              <div className="wave-card">
                <i></i><i></i><i></i><i></i>
                <span>AI interviewer speaking</span>
              </div>
            </div>
          </div>

          <div className="feature-grid">
            <button
              type="button"
              className="feature-card landing-feature-card"
              onClick={() => openFeature('interview')}
            >
              <span className="icon">AI</span>
              <h3>Voice AI interviews</h3>
              <p>Practice behavioral and technical rounds tailored to each job description.</p>
              <span className="landing-feature-link">Open interview practice</span>
            </button>

            <button
              type="button"
              className="feature-card landing-feature-card"
              onClick={() => openFeature('resume', { requiresResumeUpload: true })}
            >
              <span className="icon">CV</span>
              <h3>Resume intelligence</h3>
              <p>AI-powered advice finds stronger bullets, missing keywords, and role fit.</p>
              <span className="landing-feature-link">{isSignedIn ? 'Open Resume Helper' : 'Sign in and upload resume'}</span>
            </button>

            <button
              type="button"
              className="feature-card landing-feature-card"
              onClick={() => openFeature('networking', { requiresResumeUpload: true })}
            >
              <span className="icon">NW</span>
              <h3>Network map</h3>
              <p>Discover peers, mentors, alumni, and recruiters near your target companies.</p>
              <span className="landing-feature-link">{isSignedIn ? 'Open Networking' : 'Sign in and upload resume'}</span>
            </button>

            <button
              type="button"
              className="feature-card landing-feature-card"
              onClick={() => openFeature('jobs', { requiresResumeUpload: true })}
            >
              <span className="icon">JD</span>
              <h3>Job matching</h3>
              <p>See recommended opportunities with transparent match reasons and skill gaps.</p>
              <span className="landing-feature-link">{isSignedIn ? 'Open Job Finder' : 'Sign in and upload resume'}</span>
            </button>
          </div>

          <div className="pricing-section">
            <div>
              <p className="eyebrow">Pricing</p>
              <h2>Simple enough for students. Serious enough for a job search.</h2>
            </div>

            <div className="price-card">
              <h3>Free</h3>
              <strong>$0</strong>
              <p>Resume upload, starter interview sessions, and basic job matches.</p>
              <button
                className="secondary-btn"
                onClick={() => isSignedIn ? navigate('/dashboard') : navigate(getAuthPath(getDashboardPath('resume')))}
              >
                {isSignedIn ? 'Go to Dashboard' : 'Start Free'}
              </button>
            </div>

            <div className="price-card premium">
              <span className="premium-badge">Best for active search</span>
              <h3>Premium</h3>
              <strong>$12/mo</strong>
              <p>Unlimited practice, network graph, camera coaching, and deeper feedback.</p>
              <button
                className="primary-btn"
                onClick={() => isSignedIn ? openFeature('networking') : navigate(getAuthPath(getDashboardPath('resume')))}
              >
                {isSignedIn ? 'Explore Premium Features' : 'Unlock Premium'}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="app-footer landing-footer">
        <button
          className="secondary-btn app-footer-action"
          onClick={() => isSignedIn ? navigate('/dashboard') : navigate('/auth')}
        >
          {isSignedIn ? 'Open Dashboard' : 'Sign In'}
        </button>
        <p className="app-footer-credit">Brought to you by Gabriel Cruz &amp; Jorge Ramirez</p>
      </footer>
    </div>
  )
}
