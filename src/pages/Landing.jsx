import { useNavigate } from 'react-router-dom'

export default function Landing() {
  const navigate = useNavigate()

  return (
    <div className="app" style={{ gridTemplateColumns: '1fr' }}>
      <main className="content">
        <section className="page active" style={{ display: 'block' }}>
          <header className="topbar">
            <div>
              <p className="eyebrow">AI career preparation platform</p>
              <h1>Practice interviews, sharpen your resume, and find roles that fit.</h1>
            </div>
            <div className="top-actions">
              <button className="ghost-btn" onClick={() => navigate('/auth')}>Sign In</button>
              <button className="primary-btn" onClick={() => navigate('/auth')}>Get Started</button>
            </div>
          </header>

          <div className="hero-grid">
            <div className="hero-copy">
              <div className="pill-row">
                <span>Voice AI interviews</span>
                <span>Resume feedback</span>
                <span>Networking</span>
                <span>Job discovery</span>
              </div>
              <h2>Train for the interview you actually want.</h2>
              <p>
                InterviewSim turns your resume, target roles, and job descriptions into realistic
                practice sessions with live feedback and personalized next steps.
              </p>
              <div className="cta-row">
                <button className="primary-btn" onClick={() => navigate('/auth')}>Launch Interview Room</button>
                <button className="secondary-btn" onClick={() => navigate('/auth')}>Upload Resume</button>
              </div>
            </div>
            <div className="hero-visual" aria-label="InterviewSim dashboard preview">
              <img src="https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=1200&q=80" alt="People collaborating around laptops" />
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
            <article className="feature-card">
              <span className="icon">AI</span>
              <h3>Voice AI interviews</h3>
              <p>Practice behavioral and technical rounds tailored to each job description.</p>
            </article>
            <article className="feature-card">
              <span className="icon">CV</span>
              <h3>Resume intelligence</h3>
              <p>AI-powered advice finds stronger bullets, missing keywords, and role fit.</p>
            </article>
            <article className="feature-card">
              <span className="icon">NW</span>
              <h3>Network map</h3>
              <p>Discover peers, mentors, alumni, and recruiters near your target companies.</p>
            </article>
            <article className="feature-card">
              <span className="icon">JD</span>
              <h3>Job matching</h3>
              <p>See recommended opportunities with transparent match reasons and skill gaps.</p>
            </article>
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
              <button className="secondary-btn" onClick={() => navigate('/auth')}>Start Free</button>
            </div>
            <div className="price-card premium">
              <span className="premium-badge">Best for active search</span>
              <h3>Premium</h3>
              <strong>$12/mo</strong>
              <p>Unlimited practice, network graph, camera coaching, and deeper feedback.</p>
              <button className="primary-btn" onClick={() => navigate('/auth')}>Unlock Premium</button>
            </div>
          </div>

          <footer className="footer">
            <span>InterviewSim MVP</span>
            <span>AI-Powered Career Prep</span>
          </footer>
        </section>
      </main>
    </div>
  )
}
