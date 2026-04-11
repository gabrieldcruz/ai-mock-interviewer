import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const services = [
  {
    tab: 'interview',
    label: '01',
    title: 'Voice AI interviews',
    summary: 'Practice behavioral and technical interviews built around your target role.',
    action: 'Open practice',
    signedInAction: 'Open practice',
  },
  {
    tab: 'resume',
    label: '02',
    title: 'Resume intelligence',
    summary: 'Find sharper bullets, missing keywords, and cleaner positioning before you apply.',
    action: 'Upload resume',
    signedInAction: 'Open Resume Helper',
    requiresResumeUpload: true,
  },
  {
    tab: 'networking',
    label: '03',
    title: 'Networking map',
    summary: 'Discover people, mentors, alumni, and recruiters near the companies you care about.',
    action: 'Build network',
    signedInAction: 'Open Networking',
    requiresResumeUpload: true,
  },
  {
    tab: 'jobs',
    label: '04',
    title: 'Job matching',
    summary: 'Compare roles with transparent fit signals, skill gaps, and practical next steps.',
    action: 'Find roles',
    signedInAction: 'Open Job Finder',
    requiresResumeUpload: true,
  },
]

function getDashboardPath(tab = 'interview') {
  return tab === 'interview' ? '/dashboard' : `/dashboard?tab=${tab}`
}

function getAuthPath(nextPath) {
  return `/auth?next=${encodeURIComponent(nextPath)}`
}

export default function Landing({ session = null }) {
  const navigate = useNavigate()
  const [activeServiceIndex, setActiveServiceIndex] = useState(0)
  const [isPricingMenuOpen, setIsPricingMenuOpen] = useState(false)
  const isSignedIn = Boolean(session)
  const previousServiceIndex = activeServiceIndex === 0 ? services.length - 1 : activeServiceIndex - 1
  const nextServiceIndex = (activeServiceIndex + 1) % services.length
  const visibleServices = [
    { service: services[previousServiceIndex], index: previousServiceIndex, position: 'previous' },
    { service: services[activeServiceIndex], index: activeServiceIndex, position: 'current' },
    { service: services[nextServiceIndex], index: nextServiceIndex, position: 'next' },
  ]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveServiceIndex((currentIndex) => (currentIndex + 1) % services.length)
    }, 3800)

    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!isPricingMenuOpen) {
      return undefined
    }

    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setIsPricingMenuOpen(false)
      }
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isPricingMenuOpen])

  function openFeature(tab, { requiresResumeUpload = false } = {}) {
    if (isSignedIn) {
      navigate(getDashboardPath(tab))
      return
    }

    const nextPath = requiresResumeUpload ? getDashboardPath('resume') : getDashboardPath(tab)
    navigate(getAuthPath(nextPath))
  }

  function showPreviousService() {
    setActiveServiceIndex((currentIndex) => (
      currentIndex === 0 ? services.length - 1 : currentIndex - 1
    ))
  }

  function showNextService() {
    setActiveServiceIndex((currentIndex) => (currentIndex + 1) % services.length)
  }

  function viewPricingPlans() {
    setIsPricingMenuOpen(true)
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
                <button className="ghost-btn" onClick={viewPricingPlans}>View Pricing Plans</button>
                <button className="ghost-btn" onClick={() => navigate('/dashboard')}>Open Dashboard</button>
                <button className="primary-btn" onClick={() => openFeature('resume')}>Upload Resume</button>
              </>
            ) : (
              <>
                <button className="ghost-btn" onClick={viewPricingPlans}>View Pricing Plans</button>
                <button className="ghost-btn" onClick={() => navigate('/auth')}>Sign In</button>
                <button className="primary-btn" onClick={() => navigate(getAuthPath(getDashboardPath('resume')))}>Get Started</button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="content landing-content">
        <section className="page active landing-home" style={{ display: 'block' }}>
          <div className="landing-hero">
            <div className="hero-copy">
              <p className="eyebrow">{isSignedIn ? 'Welcome to InterviewSim' : 'InterviewSim'}</p>
              <h2>Interview prep, beautifully focused.</h2>
              <p>
                Practice with an AI interviewer, tune your resume, and move toward better roles
                with a calmer, clearer plan.
              </p>
              <div className="cta-row">
                <button className="primary-btn" onClick={() => openFeature('interview')}>Start practicing</button>
                <button className="secondary-btn" onClick={() => openFeature('resume', { requiresResumeUpload: true })}>Upload resume</button>
              </div>
            </div>

            <div className="hero-visual" aria-label="InterviewSim dashboard preview">
              <img
                src="https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=1200&q=80"
                alt="People collaborating around laptops"
              />
              <div className="floating-score">
                <span>Readiness</span>
                <strong>86</strong>
                <small>+18 in 3 sessions</small>
              </div>
              <div className="wave-card">
                <i></i><i></i><i></i><i></i>
                <span>Live practice</span>
              </div>
            </div>
          </div>

          <div className="landing-intro">
            <p>One place for the moments that decide your next move.</p>
          </div>

          <div className="services-carousel" aria-roledescription="carousel" aria-label="InterviewSim services">
            <div className="services-carousel-header">
              <p className="eyebrow">Services</p>
              <h2>What we help with.</h2>
            </div>

            <div className="service-rotator" aria-live="polite">
              <button
                type="button"
                className="service-arrow"
                aria-label="Previous service"
                onClick={showPreviousService}
              >
                ‹
              </button>

              <div className="service-track" aria-live="polite">
                {visibleServices.map(({ service, index, position }) => {
                  const isActive = position === 'current'

                  return (
                    <div
                      className={`service-slide ${position}`}
                      key={`${service.title}-${position}`}
                    >
                      <span>{service.label}</span>
                      <h3>{service.title}</h3>
                      <p>{service.summary}</p>
                      {isActive ? (
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => openFeature(service.tab, {
                            requiresResumeUpload: service.requiresResumeUpload,
                          })}
                        >
                          {isSignedIn ? service.signedInAction : service.action}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="service-preview-btn"
                          onClick={() => setActiveServiceIndex(index)}
                        >
                          Preview
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>

              <button
                type="button"
                className="service-arrow"
                aria-label="Next service"
                onClick={showNextService}
              >
                ›
              </button>
            </div>

            <div className="service-dots" aria-label="Choose a service">
              {services.map((service, index) => (
                <button
                  type="button"
                  key={service.title}
                  className={index === activeServiceIndex ? 'active' : ''}
                  aria-label={`Show ${service.title}`}
                  aria-current={index === activeServiceIndex ? 'true' : undefined}
                  onClick={() => setActiveServiceIndex(index)}
                />
              ))}
            </div>
          </div>

        </section>
      </main>

      {isPricingMenuOpen ? (
        <div className="pricing-menu-backdrop" role="presentation" onClick={() => setIsPricingMenuOpen(false)}>
          <section
            className="pricing-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pricing-menu-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="pricing-menu-close"
              aria-label="Close pricing plans"
              onClick={() => setIsPricingMenuOpen(false)}
            >
              ×
            </button>

            <div className="pricing-menu-heading">
              <p className="eyebrow">Pricing</p>
              <h2 id="pricing-menu-title">Start free. Upgrade when the search gets serious.</h2>
            </div>

            <div className="pricing-menu-grid">
              <div className="price-card">
                <h3>Free</h3>
                <strong>$0</strong>
                <p>Resume upload, starter interviews, and basic job matches.</p>
                <button
                  className="secondary-btn"
                  onClick={() => {
                    setIsPricingMenuOpen(false)
                    isSignedIn ? navigate('/dashboard') : navigate(getAuthPath(getDashboardPath('resume')))
                  }}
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
                  onClick={() => {
                    setIsPricingMenuOpen(false)
                    isSignedIn ? openFeature('networking') : navigate(getAuthPath(getDashboardPath('resume')))
                  }}
                >
                  {isSignedIn ? 'Explore Premium Features' : 'Unlock Premium'}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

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
