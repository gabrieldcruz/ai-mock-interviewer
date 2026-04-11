function uniqueKeywords(values) {
  const seen = new Set()
  const list = Array.isArray(values) ? values : []

  return list.filter((value) => {
    const text = String(value || '').trim()
    if (!text) return false
    const lowered = text.toLowerCase()
    if (seen.has(lowered)) return false
    seen.add(lowered)
    return true
  })
}

function KeywordChip({ label, tone = 'default' }) {
  return <span className={`resume-chip ${tone}`}>{label}</span>
}

function MetricCard({ label, score }) {
  return (
    <div className="resume-metric-card">
      <span>{label}</span>
      <strong>{score}</strong>
    </div>
  )
}

function SectionList({ title, items, tone = 'default' }) {
  if (!items?.length) return null

  return (
    <article>
      <h3>{title}</h3>
      <div className="resume-feedback-list">
        {items.map((item, index) => (
          <div key={`${title}-${index}`} className={`resume-feedback-item ${tone}`}>
            {item}
          </div>
        ))}
      </div>
    </article>
  )
}

export default function ResumeInsights({
  resume,
  analysis,
  onboarding,
  analysisLoading,
  analysisError,
  onRefresh,
}) {
  const matchedKeywords = analysis?.keywords?.matched || []
  const missingKeywords = analysis?.keywords?.missing || []
  const score = Math.max(0, Math.min(100, Number(analysis?.score || 0)))
  const selectedIndustries = onboarding?.target_industries || []
  const selectedRoles = onboarding?.target_roles || []
  const scoreRing = `${Math.round(score * 3.6)}deg`
  const benchmarkSource = analysis?.peerComparison?.benchmarkSource === 'local_dataset'
    ? 'Local benchmark set'
    : 'Industry baseline'

  return (
    <div className="suggestions-pane">
      <article className="resume-hero-card">
        <div className="resume-hero-header">
          <div>
            <p className="eyebrow">Resume Analysis</p>
            <h3>{analysis?.focusLabel ? `${analysis.focusLabel} Fit` : 'Industry Fit'}</h3>
            <p>
              {analysis?.peerComparison?.summary
                || 'Upload a resume to score it against your selected industries and roles.'}
            </p>
          </div>

          <button
            type="button"
            className="secondary-btn"
            onClick={onRefresh}
            disabled={!resume || analysisLoading}
          >
            {analysisLoading ? 'Analyzing...' : 'Refresh Analysis'}
          </button>
        </div>

        <div className="resume-hero-grid">
          <div className="resume-score" style={{ '--ring-value': scoreRing }}>
            <strong>{score || 0}</strong>
            <span>{analysis?.ratingLabel || 'Pending'}</span>
          </div>

          <div className="resume-summary-stack">
            <div className="analysis-row">
              <span>Peer percentile</span>
              <b>{analysis?.peerComparison?.percentile ? `${analysis.peerComparison.percentile}th` : '—'}</b>
            </div>
            <div className="analysis-row">
              <span>Comparison band</span>
              <b>{analysis?.peerComparison?.label || '—'}</b>
            </div>
            <div className="analysis-row">
              <span>Benchmark</span>
              <b>{benchmarkSource}</b>
            </div>
            <div className="analysis-row">
              <span>Detected GPA</span>
              <b>{analysis?.patterns?.gpa || 'Not found'}</b>
            </div>
          </div>
        </div>

        <div className="resume-chip-row">
          {selectedIndustries.map((industry) => (
            <KeywordChip key={industry} label={industry} tone="industry" />
          ))}
          {selectedRoles.map((role) => (
            <KeywordChip key={role} label={role} tone="role" />
          ))}
        </div>
      </article>

      {analysisError && (
        <article className="resume-status-card error">
          {analysisError}
        </article>
      )}

      {analysisLoading && (
        <article className="resume-status-card">
          Comparing your resume with the selected industry signals and building tailored suggestions...
        </article>
      )}

      {analysis?.metrics?.length > 0 && (
        <div className="resume-metric-grid">
          {analysis.metrics.map((metric) => (
            <MetricCard key={metric.label} label={metric.label} score={metric.score} />
          ))}
        </div>
      )}

      {analysis?.highlights?.length > 0 && (
        <article>
          <h3>Quick Signals</h3>
          <div className="resume-pattern-grid">
            {analysis.highlights.map((item) => (
              <div key={item.label} className="resume-pattern-card">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </article>
      )}

      {analysis?.suggestions?.length > 0 && (
        <article>
          <h3>Suggestions</h3>
          <div className="resume-feedback-list">
            {analysis.suggestions.map((suggestion) => (
              <div
                key={`${suggestion.title}-${suggestion.priority}`}
                className={`resume-feedback-item ${suggestion.priority || 'default'}`}
              >
                <strong>{suggestion.title}</strong>
                <p>{suggestion.detail}</p>
                {suggestion.highlights?.length > 0 && (
                  <div className="resume-chip-row compact">
                    {suggestion.highlights.map((item) => (
                      <KeywordChip key={`${suggestion.title}-${item}`} label={item} tone="missing" />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </article>
      )}

      {(matchedKeywords.length > 0 || missingKeywords.length > 0) && (
        <article>
          <h3>Keyword Fit</h3>
          {matchedKeywords.length > 0 && (
            <>
              <p style={{ marginBottom: '8px' }}>Already showing</p>
              <div className="resume-chip-row compact">
                {matchedKeywords.map((keyword) => (
                  <KeywordChip key={keyword} label={keyword} tone="matched" />
                ))}
              </div>
            </>
          )}
          {missingKeywords.length > 0 && (
            <>
              <p style={{ margin: '14px 0 8px' }}>Worth adding where true</p>
              <div className="resume-chip-row compact">
                {missingKeywords.map((keyword) => (
                  <KeywordChip key={keyword} label={keyword} tone="missing" />
                ))}
              </div>
            </>
          )}
        </article>
      )}

      {analysis?.applicantTips?.length > 0 && (
        <article>
          <h3>From Successful Applicants</h3>
          <div className="resume-feedback-list">
            {analysis.applicantTips.map((tip, index) => (
              <div key={`tip-${index}`} className="resume-feedback-item applicant-tip">
                <div className="tip-content">
                  <strong>{tip.tip}</strong>
                  <span className="tip-source">{tip.source}</span>
                </div>
                <span className="resume-chip industry">{tip.industry}</span>
              </div>
            ))}
          </div>
        </article>
      )}

      {analysis?.industryModel?.prediction?.rankings?.length > 0 && (
        <article>
          <h3>Industry Fit Rankings (ML Model)</h3>
          <div className="industry-rankings">
            {analysis.industryModel.prediction.rankings
              .filter((r) => r.score > 5)
              .slice(0, 6)
              .map((ranking) => (
                <div key={ranking.industry} className="industry-rank-bar">
                  <span className="industry-rank-label">{ranking.industry}</span>
                  <div className="industry-rank-track">
                    <div
                      className="industry-rank-fill"
                      style={{ width: `${Math.min(ranking.score, 100)}%` }}
                    />
                  </div>
                  <span className="industry-rank-score">{ranking.score}%</span>
                </div>
              ))}
          </div>
        </article>
      )}

      <SectionList title="Strengths" items={analysis?.strengths || []} tone="success" />
      <SectionList title="Watch Outs" items={analysis?.warnings || []} tone="warning" />
    </div>
  )
}
