export default function Interview() {
  return (
    <>
      <div className="section-heading">
        <p className="eyebrow">AI Mock Interview</p>
        <h2 className="tab-page-title">Practice rounds tailored to your resume and target roles.</h2>
        <p>Paste a job description and start a realistic interview session with live feedback.</p>
      </div>

      <div className="interview-shell">
        <div className="interview-main">
          <div className="interview-stage">
            <div className="avatar-panel">
              <img src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=900&q=80" alt="AI interviewer avatar" />
              <div className="avatar-overlay">
                <span className="live-dot"></span>
                <b>AI Interviewer</b>
                <small>Voice active</small>
              </div>
              <div className="sound-ring"><i></i><i></i><i></i></div>
            </div>
            <div className="status-strip">
              <span className="active">Listening</span>
              <span>Thinking</span>
              <span>Asking follow-up</span>
              <span>Analyzing response</span>
            </div>
          </div>

          <div className="job-panel">
            <h3>Tailored question engine</h3>
            <textarea placeholder="Paste job description here to tailor your interview questions..."></textarea>
            <div className="tailor-grid">
              <span>Resume parsed</span>
              <span>Industries selected</span>
              <span>Job description mapped</span>
            </div>
          </div>
        </div>

        <aside className="interview-side">
          <div className="panel">
            <h3>Live transcript</h3>
            <div className="chat">
              <p><b>AI</b> Tell me about a time you used data to influence a decision.</p>
              <p style={{ color: 'var(--muted)' }}>Your responses will appear here during the session...</p>
            </div>
          </div>
          <div className="panel camera">
            <h3>Camera analysis</h3>
            <div className="signal-row"><span>Eye contact</span><b>--</b></div>
            <div className="signal-row"><span>Posture</span><b>--</b></div>
            <div className="signal-row"><span>Confidence</span><b>--</b></div>
          </div>
        </aside>
      </div>

      <div className="results-grid" style={{ marginTop: '24px' }}>
        <article className="result-card score"><span>Overall score</span><strong>--</strong><p>Complete a session to see your analysis.</p></article>
        <article className="result-card"><h3>Strengths</h3><p>Will be generated after your interview.</p></article>
        <article className="result-card"><h3>Weaknesses</h3><p>Will be generated after your interview.</p></article>
        <article className="result-card"><h3>Improvements</h3><p>Will be generated after your interview.</p></article>
      </div>
    </>
  )
}
