import { useProfile } from '../../context/ProfileContext'

export default function Jobs() {
  const { profile } = useProfile()
  const onboarding = profile?.onboarding || {}
  const industries = onboarding.target_industries || []
  const roles = onboarding.target_roles || []

  return (
    <>
      <div className="section-heading">
        <p className="eyebrow">Job Finder</p>
        <h2>Resume-aware recommendations from your skills, interests, and goals.</h2>
      </div>

      <div className="filters">
        {roles.slice(0, 3).map(r => <span key={r}>{r}</span>)}
        {industries.slice(0, 3).map(i => <span key={i}>{i}</span>)}
        {!roles.length && !industries.length && (
          <>
            <span>Set up your profile</span>
            <span>to see filters</span>
          </>
        )}
      </div>

      <div className="job-grid">
        <article className="job-card">
          <div><h3>Software Engineer Intern</h3><p>Coming soon</p></div>
          <strong>--% match</strong>
          <p><b>Why this matches you:</b> Job matching will be powered by your resume and target preferences.</p>
          <div className="tag-cloud"><span>Resume</span><span>Skills</span><span>Industry fit</span></div>
        </article>
        <article className="job-card">
          <div><h3>Data Analyst</h3><p>Coming soon</p></div>
          <strong>--% match</strong>
          <p><b>Why this matches you:</b> We'll match roles based on your uploaded resume and selected industries.</p>
          <div className="tag-cloud"><span>Analytics</span><span>Python</span><span>SQL</span></div>
        </article>
        <article className="job-card">
          <div><h3>Product Engineer</h3><p>Coming soon</p></div>
          <strong>--% match</strong>
          <p><b>Why this matches you:</b> Full matching engine coming soon with transparent skill-gap analysis.</p>
          <div className="tag-cloud"><span>Full Stack</span><span>React</span><span>APIs</span></div>
        </article>
      </div>
    </>
  )
}
